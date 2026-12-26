import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import type postgres from "postgres";
import { HttpError } from "./http";
import { gradeAttempt, pointsFor, type GradableQuestion } from "./grading";
import { EVENT_LABELS } from "./events";
import type { Domain, Form, FormSection, PublicCaseStudy, PublicQuestion, QuestionContent, QuestionType, Response } from "./types";

export type ExamRow = {
  id: number;
  code: string;
  title: string;
  level: string;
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

export type AttemptRow = {
  id: number;
  user_id: number;
  exam_id: number;
  status: "checkin" | "in_progress" | "submitted" | "expired" | "revoked" | "abandoned";
  form: Form | Record<string, never>;
  responses: Record<string, Response>;
  flags: number[];
  comment_flags: number[];
  item_comments: Record<string, string>;
  locked_before: number;
  current_index: number;
  max_seen: number;
  session_token: string | null;
  checkin: Record<string, unknown>;
  strikes: number;
  started_at: Date | null;
  deadline: Date | null;
  last_seen_at: Date | null;
  submitted_at: Date | null;
  score: number | null;
  passed: boolean | null;
  result: unknown;
  revoked_reason: string | null;
  created_at: Date;
};

type Tx = postgres.TransactionSql | postgres.Sql;

export const CHECKIN_STEPS = ["system", "workspace", "rules", "agreement"] as const;

// ---------------------------------------------------------------- loading

export async function getAttemptForUser(tx: Tx, id: number, userId: number, lock = false) {
  const rows = lock
    ? await tx<AttemptRow[]>`select * from attempts where id = ${id} and user_id = ${userId} for update`
    : await tx<AttemptRow[]>`select * from attempts where id = ${id} and user_id = ${userId}`;
  if (!rows[0]) throw new HttpError(404, "Exam session not found");
  const a = rows[0];
  a.id = Number(a.id);
  a.exam_id = Number(a.exam_id);
  return a;
}

export async function getExam(tx: Tx, id: number) {
  const [e] = await tx<ExamRow[]>`select * from exams where id = ${id}`;
  if (!e) throw new HttpError(404, "Exam not found");
  e.id = Number(e.id);
  return e;
}

/** Only the browser tab that holds the current session token may act on an attempt. */
export function checkSession(a: AttemptRow, token: string | null) {
  if (a.session_token && token !== a.session_token) {
    throw new HttpError(409, "This exam was opened in another window or device.", "session_moved");
  }
}

export function newSessionToken() {
  return randomBytes(24).toString("base64url");
}

export function sectionOf(form: Form, index: number): FormSection | undefined {
  return form.sections.find((s) => index >= s.start && index < s.end);
}

// ---------------------------------------------------------------- form assembly

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type BankRow = {
  id: number;
  type: QuestionType;
  domain_key: string;
  content: QuestionContent;
  case_study_id: number | null;
  set_key: string | null;
  set_order: number;
};

/** Split `total` across domains by the midpoint of each published weight range (largest remainder). */
export function allocate(domains: Domain[], total: number, available: Record<string, number>): Record<string, number> {
  const mids = domains.map((d) => (d.min + d.max) / 2);
  const sum = mids.reduce((a, b) => a + b, 0) || 1;
  const raw = domains.map((d, i) => ({ key: d.key, exact: (mids[i] / sum) * total }));
  const out: Record<string, number> = {};
  for (const r of raw) out[r.key] = Math.min(Math.floor(r.exact), available[r.key] ?? 0);
  let left = total - Object.values(out).reduce((a, b) => a + b, 0);
  const order = [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1));
  // hand out the remainder, first by fractional part, then anywhere with spare questions
  for (let pass = 0; pass < 2 && left > 0; pass++) {
    for (const r of order) {
      if (left <= 0) break;
      if ((available[r.key] ?? 0) > out[r.key]) {
        out[r.key]++;
        left--;
      }
    }
    if (pass === 1) {
      let progressed = true;
      while (left > 0 && progressed) {
        progressed = false;
        for (const r of order) {
          if (left > 0 && (available[r.key] ?? 0) > out[r.key]) {
            out[r.key]++;
            left--;
            progressed = true;
          }
        }
      }
    }
  }
  return out;
}

export async function buildForm(tx: Tx, exam: ExamRow): Promise<Form> {
  const bank = await tx<BankRow[]>`
    select q.id::int, q.type, q.domain_key, q.content, q.case_study_id::int, q.set_key, q.set_order
    from questions q
    left join case_studies c on c.id = q.case_study_id
    where q.exam_id = ${exam.id} and q.active and (q.case_study_id is null or c.active)`;

  const sets = new Map<string, BankRow[]>();
  const cases = new Map<number, BankRow[]>();
  const standalone: BankRow[] = [];
  for (const q of bank) {
    if (q.case_study_id) cases.set(q.case_study_id, [...(cases.get(q.case_study_id) ?? []), q]);
    else if (q.set_key) sets.set(q.set_key, [...(sets.get(q.set_key) ?? []), q]);
    else standalone.push(q);
  }

  const chosenSets = shuffle([...sets.values()]).slice(0, exam.solution_sets);
  const chosenCases = shuffle([...cases.entries()]).slice(0, exam.case_studies);
  const reserved = chosenSets.reduce((n, s) => n + s.length, 0) + chosenCases.reduce((n, [, qs]) => n + qs.length, 0);
  const target = Math.max(0, exam.question_count - reserved);

  const byDomain = new Map<string, BankRow[]>();
  for (const q of standalone) byDomain.set(q.domain_key, [...(byDomain.get(q.domain_key) ?? []), q]);
  const available = Object.fromEntries([...byDomain].map(([k, v]) => [k, v.length]));
  const counts = allocate(exam.domains, target, available);
  const picked = shuffle(exam.domains.flatMap((d) => shuffle(byDomain.get(d.key) ?? []).slice(0, counts[d.key] ?? 0)));

  const items: number[] = [];
  const sections: FormSection[] = [];
  const shuffles: Record<string, string[]> = {};
  const push = (kind: FormSection["kind"], title: string, qs: BankRow[], caseStudyId?: number) => {
    if (!qs.length) return;
    const start = items.length;
    for (const q of qs) {
      items.push(q.id);
      const c = q.content;
      if ((q.type === "single" || q.type === "multi") && c.options) shuffles[q.id] = shuffle(c.options.map((o) => o.id));
      if (q.type === "order" && c.items) shuffles[q.id] = shuffle(c.items.map((o) => o.id));
      if (q.type === "match" && c.choices) shuffles[q.id] = shuffle(c.choices.map((o) => o.id));
    }
    sections.push({ kind, title, start, end: items.length, ...(caseStudyId ? { caseStudyId } : {}) });
  };

  push("standard", "Questions", picked);
  for (const s of chosenSets) push("solution", "Problem-solution set", [...s].sort((a, b) => a.set_order - b.set_order));
  for (const [caseId, qs] of chosenCases) push("case", "Case study", shuffle(qs), caseId);
  if (!items.length) throw new HttpError(409, "This exam has no questions yet");
  return { items, sections, shuffles };
}

// ---------------------------------------------------------------- client view

function applyShuffle(content: QuestionContent, order: string[] | undefined): QuestionContent {
  if (!order) return content;
  const sortBy = <T extends { id: string }>(list?: T[]) =>
    list ? order.map((id) => list.find((x) => x.id === id)).filter((x): x is T => !!x) : list;
  return {
    ...content,
    options: content.options && sortBy(content.options),
    items: content.items && sortBy(content.items),
    choices: content.choices && sortBy(content.choices),
  };
}

export async function publicQuestions(tx: Tx, form: Form) {
  const rows = await tx<{ id: number; type: QuestionType; stem: string; content: QuestionContent; case_study_id: number | null }[]>`
    select id::int, type, stem, content, case_study_id::int from questions where id = any(${form.items})`;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const questions: PublicQuestion[] = form.items.map((id) => {
    const r = byId.get(id);
    if (!r) return { id, type: "single", stem: "(This question was removed.)", content: { options: [] }, caseStudyId: null, points: 1 };
    return {
      id,
      type: r.type,
      stem: r.stem,
      content: applyShuffle(r.content, form.shuffles[id]),
      caseStudyId: r.case_study_id,
      points: pointsFor(r.type, r.content),
    };
  });
  const caseIds = form.sections.map((s) => s.caseStudyId).filter((x): x is number => !!x);
  const caseStudies = caseIds.length
    ? await tx<PublicCaseStudy[]>`select id::int, title, tabs from case_studies where id = any(${caseIds})`
    : [];
  return { questions, caseStudies };
}

// ---------------------------------------------------------------- integrity

export { EVENT_LABELS };

const SEVERITY: Record<string, "info" | "warning" | "strike"> = {
  tab_hidden: "strike",
  fullscreen_exit: "strike",
  multi_screen: "strike",
  second_session: "strike",
  window_blur: "warning",
  copy: "warning",
  cut: "warning",
  paste: "warning",
  context_menu: "warning",
  print_screen: "warning",
  devtools: "warning",
  blocked_shortcut: "warning",
  idle: "warning",
  connection_gap: "warning",
  break_started: "info",
  break_ended: "info",
  exam_started: "info",
  fullscreen_enter: "info",
};


/**
 * Records events and applies the strike policy. Returns true when the exam was revoked.
 * Strikes that arrive within 5 seconds of the previous strike count once (one action
 * often fires several browser events, for example leaving full screen and the tab).
 */
export async function recordEvents(
  tx: Tx,
  a: AttemptRow,
  exam: ExamRow,
  events: { kind: string; detail?: string }[],
): Promise<boolean> {
  if (!events.length) return false;
  const [last] = await tx<{ at: Date }[]>`
    select at from integrity_events where attempt_id = ${a.id} and severity = 'strike' order by at desc limit 1`;
  let lastStrike = last ? new Date(last.at).getTime() : 0;
  let added = 0;
  for (const ev of events.slice(0, 30)) {
    const kind = String(ev.kind).slice(0, 40);
    let severity = SEVERITY[kind] ?? "info";
    const now = Date.now();
    if (severity === "strike" && a.status !== "in_progress") severity = "warning";
    if (severity === "strike" && now - lastStrike < 5000) severity = "warning";
    if (severity === "strike") {
      lastStrike = now;
      added++;
    }
    await tx`insert into integrity_events (attempt_id, kind, severity, detail)
             values (${a.id}, ${kind}, ${severity}, ${String(ev.detail ?? "").slice(0, 300)})`;
  }
  if (!added) return false;
  a.strikes += added;
  if (a.strikes >= exam.max_strikes && a.status === "in_progress") {
    a.status = "revoked";
    a.revoked_reason = `The exam rules were broken ${a.strikes} times.`;
    await tx`update attempts set strikes = ${a.strikes}, status = 'revoked', submitted_at = now(),
             revoked_reason = ${a.revoked_reason}, session_token = null where id = ${a.id}`;
    return true;
  }
  await tx`update attempts set strikes = ${a.strikes} where id = ${a.id}`;
  return false;
}

// ---------------------------------------------------------------- scoring

export async function finalize(tx: Tx, a: AttemptRow, exam: ExamRow, expired: boolean) {
  const form = a.form as Form;
  const qs = await tx<GradableQuestion[]>`
    select id::int, type, content, answer, domain_key from questions where id = any(${form.items})`;
  const result = gradeAttempt(qs, a.responses, exam.domains, exam.passing_score, expired);
  const status = expired ? "expired" : "submitted";
  await tx`update attempts set status = ${status}, submitted_at = now(), score = ${result.score},
           passed = ${result.passed}, result = ${tx.json(result as never)}, session_token = null
           where id = ${a.id}`;
  a.status = status;
  a.score = result.score;
  a.passed = result.passed;
  return result;
}

/** Grace period for answers in flight when the clock reaches zero. */
const GRACE_MS = 5000;

export async function expireIfDue(tx: Tx, a: AttemptRow, exam: ExamRow) {
  if (a.status === "in_progress" && a.deadline && Date.now() > new Date(a.deadline).getTime() + GRACE_MS) {
    await finalize(tx, a, exam, true);
    return true;
  }
  if (a.status === "checkin") {
    // the check-in has the seat time minus exam time to finish, as on the real exam
    const limit = (exam.seat_minutes - exam.duration_minutes) * 60_000;
    if (Date.now() > new Date(a.created_at).getTime() + Math.max(limit, 10 * 60_000)) {
      await tx`update attempts set status = 'abandoned', session_token = null where id = ${a.id}`;
      a.status = "abandoned";
      return true;
    }
  }
  return false;
}
