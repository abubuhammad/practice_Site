import { handle, json } from "@/lib/http";
import { attemptState, requireStatus, withAttempt } from "@/lib/attempt-route";
import { newSessionToken, recordEvents } from "@/lib/attempts";

/**
 * Gives this browser tab control of the attempt. Any other tab loses it.
 * Taking over from a tab that is still live counts as a strike; resuming after
 * the old tab went quiet (closed, crashed, lost power) does not.
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/claim">) => {
  const { id } = await ctx.params;
  return json(
    await withAttempt(
      req,
      id,
      async (c) => {
        const { tx, a, exam } = c;
        requireStatus(a, "checkin", "in_progress");
        const live = a.session_token && a.last_seen_at && Date.now() - new Date(a.last_seen_at).getTime() < 30_000;
        if (live && a.status === "in_progress") {
          await recordEvents(tx, a, exam, [{ kind: "second_session", detail: "Exam opened in a second window or device" }]);
        } else if (a.session_token && a.status === "in_progress") {
          await recordEvents(tx, a, exam, [{ kind: "resumed", detail: "Reconnected after the previous window went quiet" }]);
        }
        const token = newSessionToken();
        a.session_token = token;
        await tx`update attempts set session_token = ${token}, last_seen_at = now() where id = ${a.id}`;
        return { token, state: await attemptState(c) };
      },
      { checkToken: false },
    ),
  );
});
