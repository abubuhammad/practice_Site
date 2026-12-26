import { z } from "zod";
import { apiUser, handle, json, sameOrigin } from "@/lib/http";
import { siteUrl, startCheckout } from "@/lib/billing";

/** Starts a Paystack checkout for the monthly subscription or lifetime access. */
export const POST = handle(async (req: Request) => {
  sameOrigin(req);
  const user = await apiUser();
  const { plan } = z.object({ plan: z.enum(["monthly", "lifetime"]) }).parse(await req.json());
  return json(await startCheckout(user.id, plan, siteUrl(req)));
});
