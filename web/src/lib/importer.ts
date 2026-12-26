// Upserts an exam and its content by stable refs. Used by the admin import and scripts/seed.ts.
import type postgres from "postgres";
import { checkQuestion, ContentFile, QuestionInput, toStored } from "./question-schema.ts";

export type ImportReport = { exam: string; created: number; updated: number; caseStudies: number; errors: string[] };

export async function importContent(sql: postgres.Sql, raw: unknown, opts: { dryRun?: boolean } = {}): Promise<ImportReport> {
  const file = ContentFile.parse(raw);
  const e = file.exam;
  const domainKeys = new Set(e.domains.map((d) => d.key));
  const caseRefs = new Set(file.caseStudies.map((c) => c.ref));
  const errors: string[] = [];
  const questions: QuestionInput[] = [];
  const seen = new Set<string>();

  file.questions.forEach((rawQ, i) => {
    const where = `question ${i + 1}${typeof rawQ === "object" && rawQ && "ref" in rawQ ? ` (${String((rawQ as { ref: unknown }).ref)})` : ""}`;
    const parsed = QuestionInput.safeParse(rawQ);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      errors.push(`${where}: ${issue.path.join(".")} ${issue.message}`);
      return;
    }
    const q = parsed.data;
    if (seen.has(q.ref)) errors.push(`${where}: duplicate ref`);
    seen.add(q.ref);
    for (const msg of checkQuestion(q, domainKeys)) errors.push(`${where}: ${msg}`);
    if (q.caseStudy && !caseRefs.has(q.caseStudy)) errors.push(`${where}: unknown case study "${q.caseStudy}"`);
    questions.push(q);
  });

  const report: ImportReport = { exam: e.code, created: 0, updated: 0, caseStudies: file.caseStudies.length, errors };
  if (errors.length || opts.dryRun) return report;

  await sql.begin(async (tx) => {
    const [exam] = await tx<{ id: number }[]>`
      insert into exams (code, title, level, description, duration_minutes, seat_minutes, question_count,
                         passing_score, domains, solution_sets, case_studies, max_strikes, published)
      values (${e.code}, ${e.title}, ${e.level}, ${e.description}, ${e.durationMinutes}, ${e.seatMinutes},
              ${e.questionCount}, ${e.passingScore}, ${tx.json(e.domains)}, ${e.solutionSets}, ${e.caseStudies},
              ${e.maxStrikes}, ${e.published})
      on conflict (code) do update set title = excluded.title, level = excluded.level,
        description = excluded.description, duration_minutes = excluded.duration_minutes,
        seat_minutes = excluded.seat_minutes, question_count = excluded.question_count,
        passing_score = excluded.passing_score, domains = excluded.domains,
        solution_sets = excluded.solution_sets, case_studies = excluded.case_studies,
        max_strikes = excluded.max_strikes, published = excluded.published
      returning id::int`;

    const caseIds = new Map<string, number>();
    for (const c of file.caseStudies) {
      const [row] = await tx<{ id: number }[]>`
        insert into case_studies (exam_id, ref, title, tabs, active)
        values (${exam.id}, ${c.ref}, ${c.title}, ${tx.json(c.tabs)}, ${c.active})
        on conflict (exam_id, ref) do update set title = excluded.title, tabs = excluded.tabs, active = excluded.active
        returning id::int`;
      caseIds.set(c.ref, row.id);
    }

    for (const q of questions) {
      const { content, answer } = toStored(q);
      const setKey = q.type === "solution" ? q.set : null;
      const setOrder = q.type === "solution" ? q.order : 0;
      const caseId = q.caseStudy ? (caseIds.get(q.caseStudy) ?? null) : null;
      const [row] = await tx<{ inserted: boolean }[]>`
        insert into questions (exam_id, ref, domain_key, type, stem, content, answer, explanation,
                               reference_url, case_study_id, set_key, set_order, active)
        values (${exam.id}, ${q.ref}, ${q.domain}, ${q.type}, ${q.stem}, ${tx.json(content as never)},
                ${tx.json(answer as never)}, ${q.explanation}, ${q.reference}, ${caseId}, ${setKey}, ${setOrder}, ${q.active})
        on conflict (exam_id, ref) do update set domain_key = excluded.domain_key, type = excluded.type,
          stem = excluded.stem, content = excluded.content, answer = excluded.answer,
          explanation = excluded.explanation, reference_url = excluded.reference_url,
          case_study_id = excluded.case_study_id, set_key = excluded.set_key,
          set_order = excluded.set_order, active = excluded.active
        returning (xmax = 0) as inserted`;
      if (row.inserted) report.created++;
      else report.updated++;
    }
  });
  return report;
}
