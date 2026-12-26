import { handle, json } from "@/lib/http";
import { requireStatus, withAttempt } from "@/lib/attempt-route";
import { finalize } from "@/lib/attempts";

/** Ends the exam and scores it. Comments and the survey come after. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/finish">) => {
  const { id } = await ctx.params;
  return json(
    await withAttempt(req, id, async ({ tx, a, exam }) => {
      if (a.status === "submitted" || a.status === "expired") return { ok: true, status: a.status };
      requireStatus(a, "in_progress");
      await finalize(tx, a, exam, false);
      return { ok: true, status: a.status };
    }),
  );
});
