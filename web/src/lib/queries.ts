import "server-only";
import { sql } from "./db";
import type { Domain } from "./types";

export type ExamSummary = {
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
  bank_size: number;
};

export async function listExams(includeUnpublished = false) {
  return sql<ExamSummary[]>`
    select e.id::int, e.code, e.title, e.level, e.description, e.duration_minutes, e.seat_minutes,
           e.question_count, e.passing_score, e.domains, e.solution_sets, e.case_studies, e.max_strikes, e.published,
           (select count(*)::int from questions q where q.exam_id = e.id and q.active) as bank_size
    from exams e
    where ${includeUnpublished} or e.published
    order by e.level, e.code`;
}

export async function examByCode(code: string) {
  const [e] = await sql<ExamSummary[]>`
    select e.id::int, e.code, e.title, e.level, e.description, e.duration_minutes, e.seat_minutes,
           e.question_count, e.passing_score, e.domains, e.solution_sets, e.case_studies, e.max_strikes, e.published,
           (select count(*)::int from questions q where q.exam_id = e.id and q.active) as bank_size
    from exams e where lower(e.code) = lower(${code})`;
  return e ?? null;
}

export type AttemptSummary = {
  id: number;
  code: string;
  title: string;
  status: string;
  score: number | null;
  passed: boolean | null;
  strikes: number;
  created_at: Date;
  submitted_at: Date | null;
};

export async function attemptsForUser(userId: number) {
  return sql<AttemptSummary[]>`
    select a.id::int, e.code, e.title, a.status, a.score, a.passed, a.strikes, a.created_at, a.submitted_at
    from attempts a join exams e on e.id = a.exam_id
    where a.user_id = ${userId}
    order by a.created_at desc
    limit 50`;
}

export const LEVEL_LABEL: Record<string, string> = {
  fundamentals: "Fundamentals",
  associate: "Associate",
  expert: "Expert",
};

export const STATUS_LABEL: Record<string, string> = {
  checkin: "Check-in not finished",
  in_progress: "In progress",
  submitted: "Completed",
  expired: "Completed (time ran out)",
  revoked: "Ended for rule breaches",
  abandoned: "Not started",
};
