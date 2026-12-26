// End-to-end test of the free exam limit and payments, against a mock Paystack.
// Runs only against a local dev server started with the mock's settings, for example:
//   PAYSTACK_SECRET_KEY=sk_test_e2e PAYSTACK_API_BASE=http://localhost:3199 npm run dev -- -p 3100
//   E2E_BASE_URL=http://localhost:3100 E2E_PAYSTACK_MOCK_PORT=3199 E2E_PAYSTACK_SECRET=sk_test_e2e node --test tests/e2e-billing.test.mjs
// No real payment service is contacted. Never point it at production.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash, createHmac } from "node:crypto";

const BASE = process.env.E2E_BASE_URL;
const PORT = Number(process.env.E2E_PAYSTACK_MOCK_PORT);
const SECRET = process.env.E2E_PAYSTACK_SECRET;
const skip =
  !BASE || !PORT || !SECRET
    ? "set E2E_BASE_URL, E2E_PAYSTACK_MOCK_PORT and E2E_PAYSTACK_SECRET to run"
    : /localhost|127\.0\.0\.1/.test(BASE)
      ? false
      : "local servers only";

// ---------- mock Paystack ----------
const PLAN = "PLN_mock_monthly";
const mock = { tx: new Map(), plans: [], subs: [], disabled: [], amountOverride: new Map() };
const customerCode = (email) => "CUS_" + createHash("sha1").update(email).digest("hex").slice(0, 16);
let server;

function txView(ref) {
  const t = mock.tx.get(ref);
  return {
    id: 1,
    status: "success",
    reference: ref,
    amount: mock.amountOverride.get(ref) ?? t.amount,
    currency: "NGN",
    channel: "card",
    paid_at: new Date().toISOString(),
    customer: { customer_code: customerCode(t.email), email: t.email },
    plan: t.plan ?? null,
    plan_object: t.plan ? { plan_code: t.plan } : {},
    metadata: t.metadata,
  };
}

before(async () => {
  if (skip) return;
  server = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    const send = (data) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: true, message: "ok", data }));
    };
    if (req.headers.authorization !== `Bearer ${SECRET}`) {
      res.writeHead(401).end(JSON.stringify({ status: false, message: "bad key" }));
      return;
    }
    const url = new URL(req.url, "http://mock");
    const b = body ? JSON.parse(body) : {};
    if (req.method === "POST" && url.pathname === "/transaction/initialize") {
      mock.tx.set(b.reference, { amount: b.amount, email: b.email, plan: b.plan, metadata: b.metadata });
      if (b.plan) {
        // Paystack creates the subscription once the first charge succeeds
        mock.subs.push({ customer: customerCode(b.email), subscription_code: `SUB_${b.reference}`, email_token: "tok_" + b.reference, status: "active", plan: { plan_code: b.plan } });
      }
      return send({ authorization_url: `https://checkout.mock/${b.reference}`, access_code: "ac", reference: b.reference });
    }
    if (req.method === "GET" && url.pathname.startsWith("/transaction/verify/")) {
      return send(txView(decodeURIComponent(url.pathname.split("/").pop())));
    }
    if (url.pathname === "/plan") {
      if (req.method === "GET") return send(mock.plans);
      const plan = { plan_code: PLAN, name: b.name, amount: b.amount, interval: b.interval };
      mock.plans.push(plan);
      return send(plan);
    }
    if (req.method === "GET" && url.pathname === "/subscription") {
      return send(mock.subs.filter((s) => s.customer === url.searchParams.get("customer")));
    }
    if (req.method === "GET" && /^\/subscription\/[^/]+\/manage\/link$/.test(url.pathname)) {
      return send({ link: `https://manage.mock/${url.pathname.split("/")[2]}` });
    }
    if (req.method === "POST" && url.pathname === "/subscription/disable") {
      mock.disabled.push(b.code);
      return send({});
    }
    res.writeHead(404).end(JSON.stringify({ status: false, message: "not mocked" }));
  });
  await new Promise((r) => server.listen(PORT, r));
});

after(() => server?.close());

// ---------- site client ----------
function client() {
  let cookie = "";
  let token = "";
  const req = async (method, path, body) => {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Origin: BASE,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(token ? { "x-exam-session": token } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };
  const page = async (path) => {
    const res = await fetch(BASE + path, { headers: { Cookie: cookie }, redirect: "manual" });
    return { status: res.status, html: await res.text() };
  };
  return { req, page, setToken: (t) => (token = t) };
}

async function register(c, tag) {
  const email = `e2e-pay-${tag}-${Date.now()}@example.test`;
  const r = await c.req("POST", "/api/auth/register", { name: `Pay ${tag}`, email, password: "correct-horse-1" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return email;
}

/** Creates an attempt and runs check-in; returns the start response. */
async function startExam(c) {
  const r = await c.req("POST", "/api/exams/az-900/attempts");
  if (r.status !== 200) return r;
  const id = r.data.attemptId;
  const claim = await c.req("POST", `/api/attempts/${id}/claim`);
  c.setToken(claim.data.token);
  for (const step of ["system", "workspace", "rules", "agreement"]) await c.req("POST", `/api/attempts/${id}/checkin`, { step });
  const s = await c.req("POST", `/api/attempts/${id}/start`);
  return { ...s, id };
}

function webhook(payload, signature) {
  const raw = JSON.stringify(payload);
  return fetch(`${BASE}/api/paystack/webhook`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-paystack-signature": signature ?? createHmac("sha512", SECRET).update(raw).digest("hex"),
    },
    body: raw,
  });
}

const refOf = (url) => url.split("/").pop();

test("one free exam, then lifetime purchase through the callback page", { skip }, async () => {
  const c = client();
  await register(c, "life");

  let r = await c.req("GET", "/api/billing/status");
  assert.equal(r.data.kind, "free");

  // the free exam
  r = await startExam(c);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await c.req("POST", `/api/attempts/${r.id}/finish`);

  // the second is refused until payment
  r = await c.req("POST", "/api/exams/az-900/attempts");
  assert.equal(r.status, 402);
  assert.equal(r.data.code, "payment_required");
  r = await c.req("GET", "/api/billing/status");
  assert.equal(r.data.kind, "none");

  r = await c.req("POST", "/api/billing/checkout", { plan: "lifetime" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const ref = refOf(r.data.url);
  assert.equal(mock.tx.get(ref).amount, 2_000_000, "₦20,000 in kobo");
  assert.equal(mock.tx.get(ref).plan, undefined, "lifetime is not a subscription");

  const p = await c.page(`/billing/callback?reference=${ref}`);
  assert.equal(p.status, 200);
  assert.match(p.html, /Payment received/);

  r = await c.req("GET", "/api/billing/status");
  assert.equal(r.data.kind, "lifetime");

  // loading the callback again does not grant twice or fail
  assert.match((await c.page(`/billing/callback?reference=${ref}`)).html, /Payment received/);

  r = await startExam(c);
  assert.equal(r.status, 200, "can take more exams after paying");

  r = await c.req("POST", "/api/billing/checkout", { plan: "monthly" });
  assert.equal(r.status, 400, "no subscription on top of lifetime access");
});

test("monthly subscription by webhook, renewals, and signature checks", { skip }, async () => {
  const c = client();
  const email = await register(c, "month");

  let r = await c.req("POST", "/api/billing/checkout", { plan: "monthly" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const ref = refOf(r.data.url);
  assert.equal(mock.tx.get(ref).plan, PLAN, "monthly checkout uses the plan");
  assert.equal(mock.tx.get(ref).amount, 750_000, "₦7,500 in kobo");

  const charge = (reference, amount = 750_000) => ({
    event: "charge.success",
    data: { id: 9, status: "success", reference, amount, currency: "NGN", channel: "card", paid_at: new Date().toISOString(), customer: { customer_code: customerCode(email), email }, plan: { plan_code: PLAN } },
  });

  // unsigned or wrongly signed events are refused
  assert.equal((await webhook(charge(ref), "0".repeat(128))).status, 401);
  r = await c.req("GET", "/api/billing/status");
  assert.equal(r.data.kind, "free");

  assert.equal((await webhook(charge(ref))).status, 200);
  r = await c.req("GET", "/api/billing/status");
  assert.equal(r.data.kind, "monthly");
  const until1 = new Date(r.data.until).getTime();
  const daysAhead = (until1 - Date.now()) / 86_400_000;
  assert.ok(daysAhead > 27 && daysAhead < 32, `about a month of access, got ${daysAhead}`);

  // Paystack may send the same event twice: it counts once
  assert.equal((await webhook(charge(ref))).status, 200);
  r = await c.req("GET", "/api/billing/status");
  assert.equal(new Date(r.data.until).getTime(), until1);

  // a renewal charged by Paystack adds a month
  assert.equal((await webhook(charge(`renew_${Date.now()}`))).status, 200);
  r = await c.req("GET", "/api/billing/status");
  const until2 = new Date(r.data.until).getTime();
  const added = (until2 - until1) / 86_400_000;
  assert.ok(added > 27 && added < 32, `renewal adds a month, got ${added}`);

  // the subscription can be managed (change card or cancel) on Paystack's page
  r = await c.req("POST", "/api/billing/manage");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match(r.data.url, /^https:\/\/manage\.mock\/SUB_/);

  // a second subscription is refused while one is active
  r = await c.req("POST", "/api/billing/checkout", { plan: "monthly" });
  assert.equal(r.status, 400);

  // cancelling: access stays until the paid month ends, without renewing
  await webhook({ event: "subscription.not_renew", data: { subscription_code: `SUB_${ref}`, status: "non-renewing" } });
  r = await c.req("GET", "/api/billing/status");
  assert.equal(r.data.kind, "monthly");
  assert.equal(r.data.renews, false);

  // buying lifetime while subscribed cancels the subscription so it stops charging
  await webhook({ event: "subscription.create", data: { subscription_code: `SUB_${ref}`, email_token: `tok_${ref}`, status: "active", customer: { customer_code: customerCode(email), email }, plan: { plan_code: PLAN } } });
  r = await c.req("POST", "/api/billing/checkout", { plan: "lifetime" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.match((await c.page(`/billing/callback?reference=${refOf(r.data.url)}`)).html, /Payment received/);
  assert.ok(mock.disabled.includes(`SUB_${ref}`), "subscription disabled after lifetime purchase");
});

test("a payment for less than the price grants nothing", { skip }, async () => {
  const c = client();
  await register(c, "short");
  const r = await c.req("POST", "/api/billing/checkout", { plan: "lifetime" });
  const ref = refOf(r.data.url);
  mock.amountOverride.set(ref, 100);
  const p = await c.page(`/billing/callback?reference=${ref}`);
  assert.match(p.html, /Payment not completed/);
  const s = await c.req("GET", "/api/billing/status");
  assert.equal(s.data.kind, "free");
});

test("someone else's payment reference is not accepted", { skip }, async () => {
  const a = client();
  await register(a, "owner");
  const r = await a.req("POST", "/api/billing/checkout", { plan: "lifetime" });
  const b = client();
  await register(b, "other");
  const p = await b.page(`/billing/callback?reference=${refOf(r.data.url)}`);
  assert.match(p.html, /Payment not found/);
  assert.equal((await b.req("GET", "/api/billing/status")).data.kind, "free");
});
