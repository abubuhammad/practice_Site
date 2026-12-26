import { sql } from "@/lib/db";
import { apiUser, handle, HttpError, json, sameOrigin } from "@/lib/http";
import { expireIfDue, getExam, type AttemptRow } from "@/lib/attempts";
import { assertCanStart } from "@/lib/billing";

/** Registers the candidate for an exam session (check-in). Resumes an open session if there is one. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/exams/[code]/attempts">) => {
  sameOrigin(req);
  const user = await apiUser();
  const { code } = await ctx.params;
  return json(
    await sql.begin(async (tx) => {
      const [exam] = await tx<{ id: number; published: boolean }[]>`
        select id::int, published from exams where lower(code) = lower(${code})`;
      if (!exam || (!exam.published && user.role !== "admin")) throw new HttpError(404, "Exam not found");

      const open = await tx<AttemptRow[]>`
        select * from attempts where user_id = ${user.id} and status in ('checkin', 'in_progress') for update`;
      for (const a of open) {
        a.id = Number(a.id);
        const examRow = await getExam(tx, Number(a.exam_id));
        if (await expireIfDue(tx, a, examRow)) continue;
        if (Number(a.exam_id) === exam.id) return { attemptId: a.id, resumed: true };
        throw new HttpError(409, `You already have an exam in progress (${examRow.code}). Finish it first.`);
      }
      await assertCanStart(tx, user.id);
      const [a] = await tx<{ id: number }[]>`
        insert into attempts (user_id, exam_id) values (${user.id}, ${exam.id}) returning id::int`;
      return { attemptId: a.id, resumed: false };
    }),
  );
});
