import { endSession } from "@/lib/auth";
import { handle, json, sameOrigin } from "@/lib/http";

export const POST = handle(async (req: Request) => {
  sameOrigin(req);
  await endSession();
  return json({ ok: true });
});
