import { sql } from "@/lib/db";
import { apiUser, handle, HttpError, json, sameOrigin } from "@/lib/http";
import { syncSubscription } from "@/lib/billing";
import { subscriptionManageLink } from "@/lib/paystack";

/** Returns Paystack's page where the candidate can change their card or cancel the subscription. */
export const POST = handle(async (req: Request) => {
  sameOrigin(req);
  const user = await apiUser();
  let [u] = await sql<{ subscription_code: string | null }[]>`select subscription_code from users where id = ${user.id}`;
  if (!u?.subscription_code) {
    await syncSubscription(user.id);
    [u] = await sql<{ subscription_code: string | null }[]>`select subscription_code from users where id = ${user.id}`;
  }
  if (!u?.subscription_code) throw new HttpError(404, "No subscription was found for your account.");
  const { link } = await subscriptionManageLink(u.subscription_code);
  return json({ url: link });
});
