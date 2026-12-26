import "server-only";
import { sql } from "./db";
import { fromStored, type ExamInput } from "./question-schema";
import type { Domain } from "./types";

type ExamRow = {
  id: number;
  code: string;
  title: string;
  level: "fundamentals" | "associate" | "expert";
  description: string;
  duration_minutes: number;
  seat_minutes: number;
  question_count: number;
  passing_score: number;
  domains: Domain[];
  solution_sets: number;
  case_studies: number;
  max_strikes: number;
  published: boolean;
};

export function examToInput(e: ExamRow): ExamInput {
  return {
    code: e.code,
    title: e.title,
    level: e.level,
    description: e.description,
    durationMinutes: e.duration_minutes,
    seatMinutes: e.seat_minutes,
    questionCount: e.question_count,
    passingScore: e.passing_score,
    domains: e.domains,
    solutionSets: e.solution_sets,
    caseStudies: e.case_studies,
    maxStrikes: e.max_strikes,
    published: e.published,
  };
}

export async function examRowByCode(code: string) {
  const [e] = await sql<ExamRow[]>`select * from exams where lower(code) = lower(${code})`;
  if (e) e.id = Number(e.id);
  return e ?? null;
}

/** The whole exam in the import format: what the admin edits and what export downloads. */
export async function examAsContent(code: string) {
  const e = await examRowByCode(code);
  if (!e) return null;
  const cases = await sql<{ id: number; ref: string; title: string; tabs: { title: string; body: string }[]; active: boolean }[]>`
    select id::int, ref, title, tabs, active from case_studies where exam_id = ${e.id} order by ref`;
  const rows = await sql<Parameters<typeof fromStored>[0][]>`
    select q.ref, q.type, q.domain_key, q.stem, q.content, q.answer, q.explanation, q.reference_url,
           q.set_key, q.set_order, c.ref as case_ref, q.active
    from questions q left join case_studies c on c.id = q.case_study_id
    where q.exam_id = ${e.id} order by q.ref`;
  return {
    exam: examToInput(e),
    caseStudies: cases.map(({ ref, title, tabs, active }) => ({ ref, title, tabs, active })),
    questions: rows.map(fromStored),
  };
}
