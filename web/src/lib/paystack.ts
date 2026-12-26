import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { HttpError } from "./http";

// PAYSTACK_API_BASE exists so local tests can point at a mock server.
const BASE = () => (process.env.PAYSTACK_API_BASE || "https://api.paystack.co").replace(/\/$/, "");

function secretKey() {
  const k = process.env.PAYSTACK_SECRET_KEY;
  if (!k) throw new HttpError(503, "Payments are not set up yet. Please try again later.", "payments_off");
  return k;
}

export function paymentsEnabled() {
  return Boolean(process.env.PAYSTACK_SECRET_KEY);
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE() + path, {
    method,
    headers: { Authorization: `Bearer ${secretKey()}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
  if (!res.ok || !data.status) {
    console.error("paystack", method, path, res.status, data.message);
    throw new HttpError(502, "The payment service did not respond as expected. Please try again.");
  }
  return data.data as T;
}

export type PaystackCustomer = { id?: number; customer_code: string; email: string };
export type PaystackPlan = { plan_code: string; name?: string; amount?: number; interval?: string };

export type PaystackTransaction = {
  id: number;
  status: string; // success, failed, abandoned, ...
  reference: string;
  amount: number; // kobo
  currency: string;
  channel?: string;
  paid_at?: string | null;
  customer: PaystackCustomer;
  // verify returns the plan code as a string (plus plan_object); webhooks send an object or {}
  plan?: string | PaystackPlan | null;
  plan_object?: PaystackPlan | null;
  metadata?: unknown;
};

export function planCodeOf(t: Pick<PaystackTransaction, "plan" | "plan_object">): string | null {
  if (typeof t.plan === "string" && t.plan) return t.plan;
  if (t.plan && typeof t.plan === "object" && t.plan.plan_code) return t.plan.plan_code;
  return t.plan_object?.plan_code || null;
}

export function initializeTransaction(input: {
  email: string;
  amountKobo: number;
  reference: string;
  callbackUrl: string;
  plan?: string;
  metadata: Record<string, unknown>;
}) {
  return call<{ authorization_url: string; access_code: string; reference: string }>("POST", "/transaction/initialize", {
    email: input.email,
    amount: input.amountKobo,
    currency: "NGN",
    reference: input.reference,
    callback_url: input.callbackUrl,
    ...(input.plan ? { plan: input.plan } : {}),
    metadata: input.metadata,
  });
}

export function verifyTransaction(reference: string) {
  return call<PaystackTransaction>("GET", `/transaction/verify/${encodeURIComponent(reference)}`);
}

let planCache: { amount: number; code: string } | null = null;

/** The monthly plan's code: PAYSTACK_MONTHLY_PLAN if set, otherwise found (or created) by name on Paystack. */
export async function monthlyPlanCode(name: string, amountKobo: number): Promise<string> {
  if (process.env.PAYSTACK_MONTHLY_PLAN) return process.env.PAYSTACK_MONTHLY_PLAN;
  if (planCache?.amount === amountKobo) return planCache.code;
  const plans = await call<PaystackPlan[]>("GET", `/plan?perPage=100&interval=monthly&amount=${amountKobo}`);
  let plan = plans.find((p) => p.name === name && p.amount === amountKobo && p.interval === "monthly");
  if (!plan) plan = await call<PaystackPlan>("POST", "/plan", { name, interval: "monthly", amount: amountKobo, currency: "NGN" });
  planCache = { amount: amountKobo, code: plan.plan_code };
  return plan.plan_code;
}

export type PaystackSubscription = {
  subscription_code: string;
  email_token: string;
  status: string;
  next_payment_date?: string | null;
  plan?: PaystackPlan;
  customer?: PaystackCustomer;
};

export function listSubscriptions(customer: string | number) {
  return call<PaystackSubscription[]>("GET", `/subscription?perPage=50&customer=${encodeURIComponent(String(customer))}`);
}

export function subscriptionManageLink(code: string) {
  return call<{ link: string }>("GET", `/subscription/${encodeURIComponent(code)}/manage/link`);
}

export function disableSubscription(code: string, token: string) {
  return call<unknown>("POST", "/subscription/disable", { code, token });
}

/** Checks the x-paystack-signature header: HMAC-SHA512 of the raw body with the secret key. */
export function validSignature(rawBody: string, signature: string | null) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key || !signature) return false;
  const expected = createHmac("sha512", key).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
