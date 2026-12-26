import { handle, HttpError, json } from "@/lib/http";
import { attemptState, requireStatus, withAttempt } from "@/lib/attempt-route";
import { buildForm, CHECKIN_STEPS, recordEvents } from "@/lib/attempts";
import { assertCanStart } from "@/lib/billing";

/** Assembles the exam form and starts the clock. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/start">) => {
  const { id } = await ctx.params;
  return json(
    await withAttempt(req, id, async (c) => {
      const { tx, a, exam } = c;
      if (a.status === "in_progress") return attemptState(c);
      requireStatus(a, "checkin");
      const missing = CHECKIN_STEPS.filter((s) => !(a.checkin as Record<string, unknown>)[s]);
      if (missing.length) throw new HttpError(409, "Finish the check-in steps first.");
      await assertCanStart(tx, Number(a.user_id), a.id);
      const form = await buildForm(tx, exam);
      const [row] = await tx<{ started_at: Date; deadline: Date }[]>`
        update attempts set status = 'in_progress', form = ${tx.json(form as never)},
          started_at = now(), deadline = now() + make_interval(mins => ${exam.duration_minutes}),
          current_index = 0, locked_before = 0, max_seen = 0, last_seen_at = now()
        where id = ${a.id} returning started_at, deadline`;
      Object.assign(a, { status: "in_progress", form, started_at: row.started_at, deadline: row.deadline });
      await recordEvents(tx, a, exam, [{ kind: "exam_started" }]);
      return attemptState(c);
    }),
  );
});
