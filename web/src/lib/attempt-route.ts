import "server-only";
import type postgres from "postgres";
import { sql } from "./db";
import { apiUser, HttpError, sameOrigin } from "./http";
import type { SessionUser } from "./auth";
import { checkSession, expireIfDue, getAttemptForUser, getExam, publicQuestions, type AttemptRow, type ExamRow } from "./attempts";
import type { Form } from "./types";

export type AttemptCtx = { tx: postgres.TransactionSql; a: AttemptRow; exam: ExamRow; user: SessionUser };

/**
 * Runs an attempt action in a transaction with the attempt row locked.
 * Expires overdue attempts first, then checks the browser session token.
 */
export async function withAttempt<T>(
  req: Request,
  idParam: string,
  fn: (c: AttemptCtx) => Promise<T>,
  opts: { checkToken?: boolean } = {},
): Promise<T> {
  if (req.method !== "GET") sameOrigin(req);
  const user = await apiUser();
  const id = Number(idParam);
  if (!Number.isInteger(id)) throw new HttpError(404, "Exam session not found");
  return sql.begin(async (tx) => {
    const a = await getAttemptForUser(tx, id, user.id, true);
    const exam = await getExam(tx, a.exam_id);
    await expireIfDue(tx, a, exam);
    if (opts.checkToken !== false && (a.status === "checkin" || a.status === "in_progress")) {
      checkSession(a, req.headers.get("x-exam-session"));
    }
    return fn({ tx, a, exam, user });
  }) as Promise<T>;
}

export function requireStatus(a: AttemptRow, ...allowed: AttemptRow["status"][]) {
  if (!allowed.includes(a.status)) {
    const msg =
      a.status === "revoked"
        ? "This exam was ended because the exam rules were broken."
        : a.status === "expired"
          ? "Time is up. Your exam has been submitted."
          : a.status === "submitted"
            ? "This exam has already ended."
            : a.status === "abandoned"
              ? "This exam session was closed."
              : "This action is not available now.";
    throw new HttpError(409, msg, `status_${a.status}`);
  }
}

/** Everything the exam client needs to render, without answer keys. */
export async function attemptState({ tx, a, exam, user }: AttemptCtx) {
  const started = a.status !== "checkin" && a.status !== "abandoned" && !!a.started_at;
  const form = started ? (a.form as Form) : null;
  const content = form ? await publicQuestions(tx, form) : { questions: [], caseStudies: [] };
  return {
    serverNow: Date.now(),
    user: { name: user.name, email: user.email },
    exam: {
      code: exam.code,
      title: exam.title,
      level: exam.level,
      durationMinutes: exam.duration_minutes,
      seatMinutes: exam.seat_minutes,
      questionCount: exam.question_count,
      passingScore: exam.passing_score,
      maxStrikes: exam.max_strikes,
    },
    attempt: {
      id: a.id,
      status: a.status,
      checkin: a.checkin,
      createdAt: new Date(a.created_at).getTime(),
      startedAt: a.started_at ? new Date(a.started_at).getTime() : null,
      deadline: a.deadline ? new Date(a.deadline).getTime() : null,
      currentIndex: a.current_index,
      lockedBefore: a.locked_before,
      maxSeen: a.max_seen,
      responses: a.responses,
      flags: a.flags,
      commentFlags: a.comment_flags,
      itemComments: a.item_comments,
      strikes: a.strikes,
      revokedReason: a.revoked_reason,
    },
    form: form ? { items: form.items, sections: form.sections } : null,
    questions: content.questions,
    caseStudies: content.caseStudies,
  };
}

export type AttemptState = Awaited<ReturnType<typeof attemptState>>;
