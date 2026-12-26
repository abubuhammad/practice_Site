import "server-only";
import { randomBytes } from "node:crypto";
import type postgres from "postgres";
import { sql } from "./db";
import { HttpError } from "./http";
import { accessFor, PRICES, type Access, type PlanKind } from "./access";
import {
  disableSubscription,
  initializeTransaction,
  listSubscriptions,
  monthlyPlanCode,
  planCodeOf,
  verifyTransaction,
  type PaystackSubscription,
  type PaystackTransaction,
} from "./paystack";

type Tx = postgres.TransactionSql | postgres.Sql;

export const MONTHLY_PLAN_NAME = "Arodonna Exam Simulator Monthly";

type BillingUser = {
  id: number;
  email: string;
  role: string;
  access_lifetime: boolean;
  access_until: Date | null;
  paystack_customer_code: string | null;
  subscription_code: string | null;
  subscription_email_token: string | null;
  subscription_status: string | null;
};

async function billingUser(tx: Tx, userId: number, lock = false) {
  const rows = lock
    ? await tx<BillingUser[]>`
        select id::int, email, role, access_lifetime, access_until, paystack_customer_code, subscription_code,
               subscription_email_token, subscription_status
        from users where id = ${userId} for update`
    : await tx<BillingUser[]>`
        select id::int, email, role, access_lifetime, access_until, paystack_customer_code, subscription_code,
               subscription_email_token, subscription_status
        from users where id = ${userId}`;
  if (!rows[0]) throw new HttpError(404, "Account not found");
  return rows[0];
}

/** What this account may do. `excludeAttemptId` leaves one attempt out of the free-exam count (the one being started). */
export async function getAccess(tx: Tx, userId: number, excludeAttemptId?: number): Promise<Access> {
  const u = await billingUser(tx, userId);
  const [{ started }] = await tx<{ started: number }[]>`
    select count(*)::int as started from attempts
    where user_id = ${userId} and started_at is not null and id <> ${excludeAttemptId ?? 0}`;
  return accessFor({ ...u, started });
}

export async function assertCanStart(tx: Tx, userId: number, excludeAttemptId?: number) {
  const access = await getAccess(tx, userId, excludeAttemptId);
  if (!access.canStart)
    throw new HttpError(
      402,
      "You have used your free exam. Subscribe or buy lifetime access to take more exams.",
      "payment_required",
    );
  return access;
}

export function siteUrl(req: Request) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}

/** Starts a Paystack checkout and returns the page to send the candidate to. */
export async function startCheckout(userId: number, plan: PlanKind, origin: string) {
  const u = await billingUser(sql, userId);
  const access = await getAccess(sql, userId);
  if (u.role === "admin") throw new HttpError(400, "Admins already have full access.");
  if (access.kind === "lifetime") throw new HttpError(400, "You already have lifetime access.");
  if (plan === "monthly" && access.kind === "monthly" && access.renews)
    throw new HttpError(400, "You already have an active subscription. You can manage it from your account page.");

  const amountKobo = PRICES[plan] * 100;
  const planCode = plan === "monthly" ? await monthlyPlanCode(MONTHLY_PLAN_NAME, amountKobo) : undefined;
  const reference = `sim_${plan === "monthly" ? "m" : "l"}_${userId}_${randomBytes(8).toString("hex")}`;
  await sql`
    insert into payments (user_id, reference, kind, amount_kobo, detail)
    values (${userId}, ${reference}, ${plan}, ${amountKobo}, ${sql.json({ plan: planCode ?? null })})`;
  const init = await initializeTransaction({
    email: u.email,
    amountKobo,
    reference,
    plan: planCode,
    callbackUrl: `${origin}/billing/callback`,
    metadata: { user_id: userId, kind: plan, cancel_action: `${origin}/pricing` },
  });
  return { url: init.authorization_url, reference };
}

type Applied = { status: "granted" | "already" | "pending" | "failed" | "ignored"; kind?: string; userId?: number };

/**
 * Records a Paystack transaction and grants what it paid for. Safe to call any number of times for the same
 * transaction (callback, webhook, retries): access is only granted once per reference.
 */
export async function applyTransaction(t: PaystackTransaction): Promise<Applied> {
  const result = await sql.begin(async (tx): Promise<Applied & { disable?: { code: string; token: string } }> => {
    const [p] = await tx<{ id: number; user_id: number; kind: string; amount_kobo: number; status: string }[]>`
      select id::int, user_id::int, kind, amount_kobo, status from payments where reference = ${t.reference} for update`;

    if (p) {
      if (p.status === "success") return { status: "already", kind: p.kind, userId: p.user_id };
      if (t.status !== "success") {
        if (t.status === "failed") await tx`update payments set status = 'failed' where id = ${p.id}`;
        return { status: t.status === "failed" ? "failed" : "pending", kind: p.kind, userId: p.user_id };
      }
      if (t.currency !== "NGN" || t.amount < p.amount_kobo) {
        console.error("payment amount mismatch", t.reference, t.amount, t.currency);
        await tx`update payments set status = 'failed', detail = detail || ${tx.json({ mismatch: { amount: t.amount, currency: t.currency } })} where id = ${p.id}`;
        return { status: "failed", kind: p.kind, userId: p.user_id };
      }
      await tx`
        update payments set status = 'success', paid_at = coalesce(${t.paid_at ?? null}::timestamptz, now()),
          channel = ${t.channel ?? null}
        where id = ${p.id}`;
      const u = await billingUser(tx, p.user_id, true);
      await tx`
        update users set paystack_customer_code = coalesce(${t.customer?.customer_code ?? null}, paystack_customer_code)
        where id = ${u.id}`;
      if (p.kind === "lifetime") {
        await tx`update users set access_lifetime = true where id = ${u.id}`;
        // a running subscription would keep charging: stop it
        const live = u.subscription_status === "active" || u.subscription_status === "attention";
        const disable =
          live && u.subscription_code && u.subscription_email_token
            ? { code: u.subscription_code, token: u.subscription_email_token }
            : undefined;
        return { status: "granted", kind: "lifetime", userId: u.id, disable };
      }
      await extendMonth(tx, u.id);
      return { status: "granted", kind: p.kind, userId: u.id };
    }

    // Not a checkout we started: a monthly renewal charged by Paystack.
    const planCode = planCodeOf(t);
    if (t.status !== "success" || !planCode) return { status: "ignored" };
    if (planCode !== (await monthlyPlanCode(MONTHLY_PLAN_NAME, PRICES.monthly * 100))) return { status: "ignored" };
    const [u] = await tx<{ id: number }[]>`
      select id::int from users
      where (paystack_customer_code is not null and paystack_customer_code = ${t.customer?.customer_code ?? ""})
         or lower(email) = lower(${t.customer?.email ?? ""})
      order by (paystack_customer_code = ${t.customer?.customer_code ?? ""}) desc nulls last
      limit 1 for update`;
    if (!u) {
      console.error("renewal for unknown customer", t.reference);
      return { status: "ignored" };
    }
    const inserted = await tx`
      insert into payments (user_id, reference, kind, amount_kobo, currency, status, channel, paid_at, detail)
      values (${u.id}, ${t.reference}, 'renewal', ${t.amount}, ${t.currency}, 'success', ${t.channel ?? null},
              coalesce(${t.paid_at ?? null}::timestamptz, now()), ${tx.json({ plan: planCode })})
      on conflict (reference) do nothing returning id`;
    if (!inserted.length) return { status: "already", kind: "renewal", userId: u.id };
    await tx`
      update users set paystack_customer_code = coalesce(${t.customer?.customer_code ?? null}, paystack_customer_code)
      where id = ${u.id}`;
    await extendMonth(tx, u.id);
    return { status: "granted", kind: "renewal", userId: u.id };
  });

  if (result.disable) {
    try {
      await disableSubscription(result.disable.code, result.disable.token);
      await sql`update users set subscription_status = 'cancelled' where id = ${result.userId!}`;
    } catch (e) {
      console.error("could not cancel subscription after lifetime purchase", e);
    }
  }
  if (result.status === "granted" && result.kind === "monthly" && result.userId) await syncSubscription(result.userId);
  return { status: result.status, kind: result.kind, userId: result.userId };
}

async function extendMonth(tx: Tx, userId: number) {
  await tx`
    update users set access_until = greatest(coalesce(access_until, now()), now()) + interval '1 month'
    where id = ${userId}`;
}

/** Confirms a checkout with Paystack (used by the page Paystack sends the candidate back to). */
export async function verifyAndApply(reference: string, userId: number) {
  const [p] = await sql<{ user_id: number; kind: string; status: string }[]>`
    select user_id::int, kind, status from payments where reference = ${reference}`;
  if (!p || p.user_id !== userId) return { status: "unknown" as const };
  if (p.status === "success") return { status: "already" as const, kind: p.kind };
  const t = await verifyTransaction(reference);
  return applyTransaction(t);
}

/** Stores the candidate's subscription code and token, which are needed to manage or cancel it. Best effort. */
export async function syncSubscription(userId: number) {
  try {
    const u = await billingUser(sql, userId);
    if (!u.paystack_customer_code) return;
    const plan = await monthlyPlanCode(MONTHLY_PLAN_NAME, PRICES.monthly * 100);
    const subs = await listSubscriptions(u.paystack_customer_code);
    const mine = subs.filter((s) => !s.plan?.plan_code || s.plan.plan_code === plan);
    const pick = mine.find((s) => s.status === "active") ?? mine[0];
    if (pick) await saveSubscription(sql, userId, pick);
  } catch (e) {
    console.error("subscription sync failed", e);
  }
}

async function saveSubscription(tx: Tx, userId: number, s: PaystackSubscription) {
  await tx`
    update users set subscription_code = ${s.subscription_code}, subscription_email_token = ${s.email_token},
      subscription_status = ${s.status}
    where id = ${userId}`;
}

/** Handles subscription webhooks: created, will not renew, disabled, payment failed. */
export async function applySubscriptionEvent(event: string, data: PaystackSubscription & { subscription?: PaystackSubscription }) {
  if (event === "subscription.create") {
    const [u] = await sql<{ id: number }[]>`
      select id::int from users
      where (paystack_customer_code is not null and paystack_customer_code = ${data.customer?.customer_code ?? ""})
         or lower(email) = lower(${data.customer?.email ?? ""})
      limit 1`;
    if (u) {
      await saveSubscription(sql, u.id, data);
      await sql`
        update users set paystack_customer_code = coalesce(paystack_customer_code, ${data.customer?.customer_code ?? null})
        where id = ${u.id}`;
    }
    return;
  }
  const sub = data.subscription ?? data;
  const code = sub.subscription_code;
  if (!code) return;
  const status =
    event === "invoice.payment_failed" ? "attention" : event === "subscription.not_renew" ? "non-renewing" : sub.status || "cancelled";
  await sql`update users set subscription_status = ${status} where subscription_code = ${code}`;
}

export type PaymentRow = {
  id: number;
  reference: string;
  kind: string;
  amount_kobo: number;
  status: string;
  channel: string | null;
  paid_at: Date | null;
  created_at: Date;
};

export function paymentsFor(userId: number) {
  return sql<PaymentRow[]>`
    select id::int, reference, kind, amount_kobo, status, channel, paid_at, created_at
    from payments where user_id = ${userId} and status <> 'pending'
    order by created_at desc limit 50`;
}

export const PAYMENT_KIND_LABEL: Record<string, string> = {
  monthly: "Monthly subscription",
  renewal: "Monthly renewal",
  lifetime: "Lifetime access",
  grant: "Given by admin",
};
