import { z } from "zod";
import { handle, json } from "@/lib/http";
import { requireStatus, withAttempt } from "@/lib/attempt-route";
import type { Form } from "@/lib/types";

const Body = z.object({
  itemComments: z.record(z.string().max(12), z.string().max(2000)).default({}),
  survey: z.record(z.string().max(40), z.union([z.string().max(1000), z.number()])).optional(),
});

/** Post-exam comments on items marked "Comment later", and the short survey. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/feedback">) => {
  const { id } = await ctx.params;
  const body = Body.parse(await req.json());
  return json(
    await withAttempt(req, id, async ({ tx, a }) => {
      requireStatus(a, "submitted", "expired");
      const form = a.form as Form;
      const allowed = new Set(form.items.map(String));
      const comments = Object.fromEntries(
        Object.entries(body.itemComments).filter(([qid, t]) => allowed.has(qid) && t.trim()),
      );
      await tx`update attempts set item_comments = ${tx.json(comments)},
               survey = coalesce(${body.survey ? tx.json(body.survey) : null}::jsonb, survey) where id = ${a.id}`;
      return { ok: true };
    }),
  );
});
