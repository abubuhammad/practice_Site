import { handle, json } from "@/lib/http";
import { attemptState, withAttempt } from "@/lib/attempt-route";

export const GET = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]">) => {
  const { id } = await ctx.params;
  return json(await withAttempt(req, id, (c) => attemptState(c), { checkToken: false }));
});
