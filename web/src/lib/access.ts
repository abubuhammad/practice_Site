// Who may start an exam. Pure functions: shared by the server and the tests.

function price(env: string | undefined, fallback: number) {
  const n = Number(env);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/** Prices in naira. */
export const PRICES = {
  monthly: price(process.env.PRICE_MONTHLY_NGN, 7500),
  lifetime: price(process.env.PRICE_LIFETIME_NGN, 20000),
};

export const FREE_EXAMS = 1;

/** Monthly access stays open this long past its end date, so a renewal that is a little late does not lock anyone out. */
export const GRACE_DAYS = 3;

export type PlanKind = "monthly" | "lifetime";

export type AccessInput = {
  role: string;
  access_lifetime: boolean;
  access_until: Date | string | null;
  subscription_status: string | null;
  /** exams this account has started (the clock ran), not counting the one being checked */
  started: number;
};

export type Access = {
  kind: "admin" | "lifetime" | "monthly" | "free" | "none";
  canStart: boolean;
  /** when monthly access ends (without the grace period) */
  until: Date | null;
  freeLeft: number;
  renews: boolean;
};

export function accessFor(r: AccessInput, now = new Date()): Access {
  const until = r.access_until ? new Date(r.access_until) : null;
  const freeLeft = Math.max(0, FREE_EXAMS - r.started);
  const renews = r.subscription_status === "active" || r.subscription_status === "attention";
  if (r.role === "admin") return { kind: "admin", canStart: true, until, freeLeft, renews };
  if (r.access_lifetime) return { kind: "lifetime", canStart: true, until, freeLeft, renews: false };
  if (until && until.getTime() + GRACE_DAYS * 86_400_000 > now.getTime())
    return { kind: "monthly", canStart: true, until, freeLeft, renews };
  if (freeLeft > 0) return { kind: "free", canStart: true, until, freeLeft, renews: false };
  return { kind: "none", canStart: false, until, freeLeft: 0, renews: false };
}

export function naira(n: number) {
  return "₦" + n.toLocaleString("en-NG");
}
