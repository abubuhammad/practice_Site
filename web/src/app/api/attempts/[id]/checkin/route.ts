import { z } from "zod";
import { handle, json } from "@/lib/http";
import { attemptState, requireStatus, withAttempt } from "@/lib/attempt-route";
import { CHECKIN_STEPS } from "@/lib/attempts";

const Body = z.object({
  step: z.enum(CHECKIN_STEPS),
  accept: z.boolean().default(true),
  data: z.record(z.string(), z.unknown()).default({}),
});

/** Records a completed check-in step. Declining the candidate agreement ends the session. */
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/checkin">) => {
  const { id } = await ctx.params;
  const body = Body.parse(await req.json());
  return json(
    await withAttempt(req, id, async (c) => {
      const { tx, a } = c;
      requireStatus(a, "checkin");
      if (body.step === "agreement" && !body.accept) {
        await tx`update attempts set status = 'abandoned', session_token = null,
                 checkin = checkin || ${tx.json({ agreement: { accepted: false, at: Date.now() } })} where id = ${a.id}`;
        a.status = "abandoned";
        return attemptState(c);
      }
      const entry = { [body.step]: { ...body.data, accepted: true, at: Date.now() } };
      a.checkin = { ...a.checkin, ...entry };
      await tx`update attempts set checkin = checkin || ${tx.json(entry as never)}, last_seen_at = now() where id = ${a.id}`;
      return attemptState(c);
    }),
  );
});
