import { test } from "node:test";
import assert from "node:assert/strict";
import { accessFor, GRACE_DAYS, naira, PRICES } from "../src/lib/access.ts";

const now = new Date("2027-03-15T12:00:00Z");
const base = { role: "candidate", access_lifetime: false, access_until: null, subscription_status: null, started: 0 };
const days = (n: number) => new Date(now.getTime() + n * 86_400_000);

test("prices are 7,500 a month and 20,000 once", () => {
  assert.equal(PRICES.monthly, 7500);
  assert.equal(PRICES.lifetime, 20000);
  assert.equal(naira(7500), "₦7,500");
});

test("a new account has one free exam, then must pay", () => {
  assert.deepEqual(
    [accessFor(base, now).kind, accessFor(base, now).canStart, accessFor(base, now).freeLeft],
    ["free", true, 1],
  );
  const used = accessFor({ ...base, started: 1 }, now);
  assert.equal(used.kind, "none");
  assert.equal(used.canStart, false);
});

test("monthly access lasts to its end date plus a short grace period", () => {
  assert.equal(accessFor({ ...base, started: 5, access_until: days(10), subscription_status: "active" }, now).kind, "monthly");
  assert.equal(accessFor({ ...base, started: 5, access_until: days(10), subscription_status: "active" }, now).renews, true);
  assert.equal(accessFor({ ...base, started: 5, access_until: days(-(GRACE_DAYS - 1)) }, now).canStart, true);
  assert.equal(accessFor({ ...base, started: 5, access_until: days(-(GRACE_DAYS + 1)) }, now).canStart, false);
  // a cancelled subscription keeps access until the paid month ends, without renewing
  const cancelled = accessFor({ ...base, started: 5, access_until: days(3), subscription_status: "non-renewing" }, now);
  assert.equal(cancelled.canStart, true);
  assert.equal(cancelled.renews, false);
});

test("lifetime access and admins can always start", () => {
  assert.equal(accessFor({ ...base, started: 40, access_lifetime: true }, now).kind, "lifetime");
  assert.equal(accessFor({ ...base, started: 40, role: "admin" }, now).canStart, true);
});

test("an expired subscription falls back to the free exam if it was never used", () => {
  const a = accessFor({ ...base, access_until: days(-30) }, now);
  assert.equal(a.kind, "free");
});
