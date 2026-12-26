import { applySubscriptionEvent, applyTransaction } from "@/lib/billing";
import { validSignature, type PaystackSubscription, type PaystackTransaction } from "@/lib/paystack";

/**
 * Paystack webhook. Set this URL in the Paystack dashboard (Settings → API Keys & Webhooks).
 * Events are signed with the secret key; anything unsigned is refused.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!validSignature(raw, req.headers.get("x-paystack-signature"))) {
    return new Response("invalid signature", { status: 401 });
  }
  let body: { event?: string; data?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }
  try {
    const event = body.event ?? "";
    if (event === "charge.success") {
      await applyTransaction({ ...(body.data as PaystackTransaction), status: "success" });
    } else if (
      event === "subscription.create" ||
      event === "subscription.not_renew" ||
      event === "subscription.disable" ||
      event === "invoice.payment_failed"
    ) {
      await applySubscriptionEvent(event, body.data as PaystackSubscription);
    }
    return new Response("ok");
  } catch (e) {
    console.error("paystack webhook", e);
    // a non-2xx answer makes Paystack retry later
    return new Response("error", { status: 500 });
  }
}
