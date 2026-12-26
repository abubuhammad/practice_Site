// Validation for exam content (questions, case studies, exams). Pure: used by the
// admin API and by scripts/seed.ts, so imports carry explicit extensions.
import { z } from "zod";

const id = z.string().trim().min(1).max(64);
const text = z.string().trim().min(1).max(4000);
const choice = z.object({ id, text });

const uniqueIds = (list: { id: string }[]) => new Set(list.map((x) => x.id)).size === list.length;

const base = {
  ref: z.string().trim().min(1).max(80),
  domain: z.string().trim().min(1).max(40),
  stem: text,
  exhibit: z.string().max(8000).optional(),
  explanation: z.string().max(6000).default(""),
  reference: z.string().url().max(500).or(z.literal("")).default(""),
  caseStudy: z.string().max(80).optional(),
  active: z.boolean().default(true),
};

export const QuestionInput = z.discriminatedUnion("type", [
  z.object({
    ...base,
    type: z.literal("single"),
    options: z.array(choice).min(2).max(8).refine(uniqueIds, "Option ids must be unique"),
    correct: id,
  }),
  z.object({
    ...base,
    type: z.literal("multi"),
    options: z.array(choice).min(3).max(10).refine(uniqueIds, "Option ids must be unique"),
    correct: z.array(id).min(2),
  }),
  z.object({
    ...base,
    type: z.literal("yesno"),
    statements: z.array(choice).min(2).max(6).refine(uniqueIds, "Statement ids must be unique"),
    values: z.record(id, z.boolean()),
  }),
  z.object({
    ...base,
    type: z.literal("order"),
    items: z.array(choice).min(3).max(10).refine(uniqueIds, "Item ids must be unique"),
    sequence: z.array(id).min(2),
  }),
  z.object({
    ...base,
    type: z.literal("match"),
    choices: z.array(choice).min(2).max(10).refine(uniqueIds, "Choice ids must be unique"),
    targets: z.array(choice).min(1).max(8).refine(uniqueIds, "Target ids must be unique"),
    map: z.record(id, id),
  }),
  z.object({
    ...base,
    type: z.literal("dropdown"),
    template: text,
    slots: z.record(id, z.object({ options: z.array(z.string().trim().min(1).max(300)).min(2).max(8) })),
    map: z.record(id, z.string()),
  }),
  z.object({
    ...base,
    type: z.literal("solution"),
    set: z.string().trim().min(1).max(80),
    order: z.number().int().min(0).default(0),
    goal: text,
    correct: z.enum(["yes", "no"]),
  }),
]);

export type QuestionInput = z.infer<typeof QuestionInput>;

export const CaseStudyInput = z.object({
  ref: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  tabs: z.array(z.object({ title: z.string().trim().min(1).max(80), body: z.string().trim().min(1).max(20000) })).min(1).max(12),
  active: z.boolean().default(true),
});
export type CaseStudyInput = z.infer<typeof CaseStudyInput>;

export const DomainInput = z.object({
  key: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  min: z.number().min(0).max(100),
  max: z.number().min(0).max(100),
});

export const ExamInput = z.object({
  code: z.string().trim().min(2).max(20),
  title: z.string().trim().min(2).max(200),
  level: z.enum(["fundamentals", "associate", "expert"]),
  description: z.string().max(4000).default(""),
  durationMinutes: z.number().int().min(5).max(300),
  seatMinutes: z.number().int().min(5).max(360),
  questionCount: z.number().int().min(1).max(120),
  passingScore: z.number().int().min(1).max(1000).default(700),
  domains: z.array(DomainInput).min(1).max(12),
  solutionSets: z.number().int().min(0).max(5).default(0),
  caseStudies: z.number().int().min(0).max(5).default(0),
  maxStrikes: z.number().int().min(1).max(20).default(3),
  published: z.boolean().default(false),
});
export type ExamInput = z.infer<typeof ExamInput>;

export const ContentFile = z.object({
  exam: ExamInput,
  caseStudies: z.array(CaseStudyInput).default([]),
  questions: z.array(z.unknown()).default([]),
});

/** Checks answer keys against the question's own ids, beyond what the shapes can say. */
export function checkQuestion(q: QuestionInput, domainKeys: Set<string>): string[] {
  const errs: string[] = [];
  if (!domainKeys.has(q.domain)) errs.push(`unknown skill area "${q.domain}"`);
  const has = (list: { id: string }[], v: string) => list.some((x) => x.id === v);
  switch (q.type) {
    case "single":
      if (!has(q.options, q.correct)) errs.push("correct is not one of the options");
      break;
    case "multi":
      if (!q.correct.every((c) => has(q.options, c))) errs.push("a correct id is not one of the options");
      if (q.correct.length >= q.options.length) errs.push("at least one option must be wrong");
      break;
    case "yesno":
      if (!q.statements.every((s) => typeof q.values[s.id] === "boolean")) errs.push("every statement needs a Yes/No value");
      break;
    case "order":
      if (!q.sequence.every((s) => has(q.items, s))) errs.push("sequence uses an unknown item");
      if (new Set(q.sequence).size !== q.sequence.length) errs.push("sequence repeats an item");
      break;
    case "match":
      for (const t of q.targets) if (!q.map[t.id]) errs.push(`target ${t.id} has no answer`);
      for (const v of Object.values(q.map)) if (!has(q.choices, v)) errs.push(`answer ${v} is not a choice`);
      break;
    case "dropdown": {
      const marks = [...q.template.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1]);
      for (const k of Object.keys(q.slots)) {
        if (!marks.includes(k)) errs.push(`slot ${k} is not in the template`);
        if (!q.slots[k].options.includes(q.map[k])) errs.push(`slot ${k}: answer is not one of its options`);
      }
      for (const m of marks) if (!q.slots[m]) errs.push(`template uses unknown slot ${m}`);
      break;
    }
  }
  return errs;
}

/** Splits a validated question into the stored public content and private answer key. */
export function toStored(q: QuestionInput) {
  const exhibit = q.exhibit ? { exhibit: q.exhibit } : {};
  switch (q.type) {
    case "single":
      return { content: { ...exhibit, options: q.options }, answer: { correct: q.correct } };
    case "multi":
      return { content: { ...exhibit, options: q.options, select: q.correct.length }, answer: { correct: q.correct } };
    case "yesno":
      return { content: { ...exhibit, statements: q.statements }, answer: { values: q.values } };
    case "order":
      return { content: { ...exhibit, items: q.items, pick: q.sequence.length }, answer: { sequence: q.sequence } };
    case "match":
      return { content: { ...exhibit, choices: q.choices, targets: q.targets }, answer: { map: q.map } };
    case "dropdown":
      return { content: { ...exhibit, template: q.template, slots: q.slots }, answer: { map: q.map } };
    case "solution":
      return { content: { ...exhibit, goal: q.goal }, answer: { correct: q.correct } };
  }
}

/** The reverse of toStored, for editing a stored question in the admin. */
export function fromStored(row: {
  ref: string;
  type: string;
  domain_key: string;
  stem: string;
  content: Record<string, unknown>;
  answer: Record<string, unknown>;
  explanation: string;
  reference_url: string;
  set_key: string | null;
  set_order: number;
  case_ref: string | null;
  active: boolean;
}): Record<string, unknown> {
  const { exhibit, select: _select, pick: _pick, goal, ...content } = row.content;
  void _select;
  void _pick;
  return {
    ref: row.ref,
    type: row.type,
    domain: row.domain_key,
    stem: row.stem,
    ...(exhibit ? { exhibit } : {}),
    ...content,
    ...(row.type === "solution" ? { set: row.set_key, order: row.set_order, goal } : {}),
    ...row.answer,
    explanation: row.explanation,
    reference: row.reference_url,
    ...(row.case_ref ? { caseStudy: row.case_ref } : {}),
    active: row.active,
  };
}
