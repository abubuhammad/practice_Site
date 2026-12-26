import { z } from "zod";
import { handle, HttpError, json } from "@/lib/http";
import { requireStatus, withAttempt } from "@/lib/attempt-route";
import { recordEvents, sectionOf } from "@/lib/attempts";
import type { Form } from "@/lib/types";

const Body = z.object({ action: z.enum(["start", "end"]) });

/**
 * Breaks follow the published rule: the clock keeps running, and questions
 * seen before the break can no longer be visited. No breaks inside a
 * problem-solution set.
 */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/break">) => {
  const { id } = await ctx.params;
  const { action } = Body.parse(await req.json());
  return json(
    await withAttempt(req, id, async ({ tx, a, exam }) => {
      requireStatus(a, "in_progress");
      if (action === "end") {
        await recordEvents(tx, a, exam, [{ kind: "break_ended" }]);
        await tx`update attempts set last_seen_at = now() where id = ${a.id}`;
        return { ok: true, lockedBefore: a.locked_before, currentIndex: a.current_index };
      }
      const form = a.form as Form;
      const sec = sectionOf(form, a.locked_before);
      if (sec?.kind === "solution") throw new HttpError(409, "Breaks are not allowed during a problem-solution set.");
      const lockedBefore = Math.max(a.locked_before, a.max_seen + 1);
      await recordEvents(tx, a, exam, [{ kind: "break_started", detail: `Questions 1-${lockedBefore} locked` }]);
      await tx`update attempts set locked_before = ${lockedBefore}, current_index = ${lockedBefore},
               max_seen = greatest(max_seen, ${Math.min(lockedBefore, form.items.length - 1)}), last_seen_at = now()
               where id = ${a.id}`;
      return { ok: true, lockedBefore, currentIndex: lockedBefore, finished: lockedBefore >= form.items.length };
    }),
  );
});
