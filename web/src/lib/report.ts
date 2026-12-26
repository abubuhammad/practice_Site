import "server-only";
import { sql } from "./db";
import type { AttemptResult, Domain } from "./types";

export type Report = {
  id: number;
  userName: string;
  userEmail: string;
  status: string;
  score: number | null;
  passed: boolean | null;
  result: AttemptResult | null;
  startedAt: Date | null;
  submittedAt: Date | null;
  strikes: number;
  revokedReason: string | null;
  exam: { code: string; title: string; passingScore: number; maxStrikes: number; domains: Domain[]; durationMinutes: number };
  events: { kind: string; severity: string; detail: string; at: Date }[];
};

/** A score report, for its owner or (with ownerId null) for an admin. */
export async function loadReport(attemptId: number, ownerId: number | null): Promise<Report | null> {
  const [r] = await sql<
    {
      id: number;
      user_id: number;
      name: string;
      email: string;
      status: string;
      score: number | null;
      passed: boolean | null;
      result: AttemptResult | null;
      started_at: Date | null;
      submitted_at: Date | null;
      strikes: number;
      revoked_reason: string | null;
      code: string;
      title: string;
      passing_score: number;
      max_strikes: number;
      domains: Domain[];
      duration_minutes: number;
    }[]
  >`
    select a.id::int, a.user_id::int, u.name, u.email, a.status, a.score, a.passed, a.result, a.started_at,
           a.submitted_at, a.strikes, a.revoked_reason, e.code, e.title, e.passing_score, e.max_strikes, e.domains,
           e.duration_minutes
    from attempts a join exams e on e.id = a.exam_id join users u on u.id = a.user_id
    where a.id = ${attemptId}`;
  if (!r || (ownerId !== null && r.user_id !== ownerId)) return null;
  const events = await sql<Report["events"]>`
    select kind, severity, detail, at from integrity_events where attempt_id = ${attemptId} order by at`;
  return {
    id: r.id,
    userName: r.name,
    userEmail: r.email,
    status: r.status,
    score: r.score,
    passed: r.passed,
    result: r.result,
    startedAt: r.started_at,
    submittedAt: r.submitted_at,
    strikes: r.strikes,
    revokedReason: r.revoked_reason,
    exam: {
      code: r.code,
      title: r.title,
      passingScore: r.passing_score,
      maxStrikes: r.max_strikes,
      domains: r.domains,
      durationMinutes: r.duration_minutes,
    },
    events,
  };
}
