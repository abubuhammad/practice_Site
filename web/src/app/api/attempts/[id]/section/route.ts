import { handle, HttpError, json } from "@/lib/http";
import { requireStatus, withAttempt } from "@/lib/attempt-route";
import { sectionOf } from "@/lib/attempts";
import type { Form } from "@/lib/types";

/** Ends the current section. Its questions can no longer be visited. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/section">) => {
  const { id } = await ctx.params;
  return json(
    await withAttempt(req, id, async ({ tx, a }) => {
      requireStatus(a, "in_progress");
      const form = a.form as Form;
      const sec = sectionOf(form, a.locked_before);
      if (!sec) throw new HttpError(409, "There are no more sections.");
      const next = sec.end;
      await tx`update attempts set locked_before = ${next}, current_index = ${next},
               max_seen = greatest(max_seen, ${Math.min(next, form.items.length - 1)}), last_seen_at = now()
               where id = ${a.id}`;
      return { ok: true, lockedBefore: next, currentIndex: next, finished: next >= form.items.length };
    }),
  );
});
