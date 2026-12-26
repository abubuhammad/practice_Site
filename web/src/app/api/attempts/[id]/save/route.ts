import { z } from "zod";
import { handle, HttpError, json } from "@/lib/http";
import { requireStatus, withAttempt } from "@/lib/attempt-route";
import { sectionOf } from "@/lib/attempts";
import type { Form, Response } from "@/lib/types";

const ResponseValue = z.union([
  z.string().max(64),
  z.array(z.string().max(64)).max(20),
  z.record(z.string().max(64), z.union([z.boolean(), z.string().max(300)])),
  z.null(),
]);

const Body = z.object({
  index: z.number().int().min(0),
  response: ResponseValue.optional(),
  review: z.boolean().optional(),
  comment: z.boolean().optional(),
  /** problem-solution items: answer and move on; the item can no longer be visited */
  commit: z.boolean().optional(),
});

function toggle(list: number[], index: number, on: boolean | undefined) {
  if (on === undefined) return list;
  const set = new Set(list);
  if (on) set.add(index);
  else set.delete(index);
  return [...set].sort((x, y) => x - y);
}

export const POST = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/save">) => {
  const { id } = await ctx.params;
  const body = Body.parse(await req.json());
  return json(
    await withAttempt(req, id, async ({ tx, a }) => {
      requireStatus(a, "in_progress");
      const form = a.form as Form;
      const current = sectionOf(form, a.locked_before);
      if (!current || body.index < a.locked_before || body.index >= current.end) {
        throw new HttpError(409, "You can no longer change the answer to this question.", "locked");
      }
      const qid = String(form.items[body.index]);
      const responses = { ...a.responses };
      if (body.response !== undefined) {
        if (body.response === null) delete responses[qid];
        else responses[qid] = body.response as Response;
      }
      const flags = current.kind === "solution" ? a.flags : toggle(a.flags, body.index, body.review);
      const commentFlags = toggle(a.comment_flags, body.index, body.comment);
      let lockedBefore = a.locked_before;
      let currentIndex = Math.max(body.index, 0);
      if (body.commit && current.kind === "solution") {
        lockedBefore = body.index + 1;
        currentIndex = body.index + 1;
      }
      const maxSeen = Math.max(a.max_seen, body.index);
      await tx`update attempts set responses = ${tx.json(responses as never)}, flags = ${tx.json(flags)},
               comment_flags = ${tx.json(commentFlags)}, locked_before = ${lockedBefore},
               current_index = ${currentIndex}, max_seen = ${maxSeen}, last_seen_at = now()
               where id = ${a.id}`;
      return { ok: true, lockedBefore, currentIndex, deadline: a.deadline ? new Date(a.deadline).getTime() : null, serverNow: Date.now() };
    }),
  );
});
