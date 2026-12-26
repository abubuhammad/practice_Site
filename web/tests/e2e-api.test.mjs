// End-to-end run of a whole exam through the HTTP API.
// Runs only when E2E_BASE_URL points at a running local server, for example:
//   E2E_BASE_URL=http://localhost:3100 node --test tests/e2e-api.test.mjs
// It creates a throwaway candidate account. Never point it at production.
import { test } from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.E2E_BASE_URL;
const skip = !BASE ? "set E2E_BASE_URL to run" : /localhost|127\.0\.0\.1/.test(BASE) ? false : "local servers only";

function client() {
  let cookie = "";
  let token = "";
  const req = async (method, path, body, extra = {}) => {
    const res = await fetch(BASE + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        Origin: BASE,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(token ? { "x-exam-session": token } : {}),
        ...extra,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
    });
    const set = res.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };
  return { req, setToken: (t) => (token = t), getToken: () => token };
}

test("a full exam: check-in, sections, locks, strikes, scoring, review", { skip }, async () => {
  const c = client();
  const email = `e2e-${Date.now()}@example.test`;
  let r = await c.req("POST", "/api/auth/register", { name: "Test Candidate", email, password: "correct-horse-1" });
  assert.equal(r.status, 200, JSON.stringify(r.data));

  r = await c.req("POST", "/api/exams/az-900/attempts");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const id = r.data.attemptId;

  // cannot start before check-in
  r = await c.req("POST", `/api/attempts/${id}/claim`);
  assert.equal(r.status, 200);
  c.setToken(r.data.token);
  r = await c.req("POST", `/api/attempts/${id}/start`);
  assert.equal(r.status, 409);

  // a request without the session token is refused
  const t = c.getToken();
  c.setToken("wrong");
  r = await c.req("POST", `/api/attempts/${id}/checkin`, { step: "system" });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, "session_moved");
  c.setToken(t);

  for (const step of ["system", "workspace", "rules", "agreement"]) {
    r = await c.req("POST", `/api/attempts/${id}/checkin`, { step });
    assert.equal(r.status, 200, `${step}: ${JSON.stringify(r.data)}`);
  }
  r = await c.req("POST", `/api/attempts/${id}/start`);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const s = r.data;
  assert.equal(s.attempt.status, "in_progress");
  assert.equal(s.form.items.length, 45);
  assert.ok(s.form.sections.some((x) => x.kind === "solution"), "has a problem-solution section");
  // no answer keys leak to the client
  const raw = JSON.stringify(s.questions);
  assert.ok(!/"correct"|"values"|"sequence"|"map"/.test(raw), "answer keys must not be sent");
  const remaining = s.attempt.deadline - s.serverNow;
  assert.ok(remaining > 44 * 60_000 && remaining <= 45 * 60_000, "45-minute clock");

  const std = s.form.sections[0];
  // answer the first standard question, then flag it
  const q0 = s.questions[0];
  const firstOption = q0.content.options?.[0]?.id ?? "x";
  r = await c.req("POST", `/api/attempts/${id}/save`, { index: 0, response: q0.type === "single" ? firstOption : null, review: true });
  assert.equal(r.status, 200, JSON.stringify(r.data));

  // a strike is recorded; two strikes 1 second apart count once
  r = await c.req("POST", `/api/attempts/${id}/heartbeat`, { index: 1, events: [{ kind: "tab_hidden" }, { kind: "fullscreen_exit" }] });
  assert.equal(r.data.strikes, 1);

  // a break locks everything seen so far
  r = await c.req("POST", `/api/attempts/${id}/break`, { action: "start" });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.lockedBefore, 2);
  r = await c.req("POST", `/api/attempts/${id}/save`, { index: 0, response: null });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, "locked");
  await c.req("POST", `/api/attempts/${id}/break`, { action: "end" });

  // ending the standard section locks it
  r = await c.req("POST", `/api/attempts/${id}/section`);
  assert.equal(r.data.lockedBefore, std.end);
  r = await c.req("POST", `/api/attempts/${id}/save`, { index: std.end - 1, response: null });
  assert.equal(r.status, 409);

  // a break is refused inside a problem-solution set
  const sol = s.form.sections.find((x) => x.kind === "solution");
  r = await c.req("POST", `/api/attempts/${id}/break`, { action: "start" });
  assert.equal(r.status, 409);

  // answering a solution item with commit locks it
  r = await c.req("POST", `/api/attempts/${id}/save`, { index: sol.start, response: "yes", commit: true });
  assert.equal(r.data.lockedBefore, sol.start + 1);
  r = await c.req("POST", `/api/attempts/${id}/save`, { index: sol.start, response: "no" });
  assert.equal(r.status, 409);

  // finish and score
  r = await c.req("POST", `/api/attempts/${id}/finish`);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  r = await c.req("GET", `/api/attempts/${id}`);
  assert.equal(r.data.attempt.status, "submitted");

  r = await c.req("POST", `/api/attempts/${id}/feedback`, { itemComments: {}, survey: { difficulty: "Hard" } });
  assert.equal(r.status, 200);

  r = await c.req("GET", `/api/attempts/${id}/review`);
  assert.equal(r.status, 200);
  assert.equal(r.data.items.length, 45);
  assert.ok(r.data.items.every((i) => i.answer), "review includes answer keys after scoring");

  // after finishing, no more answers
  r = await c.req("POST", `/api/attempts/${id}/save`, { index: 1, response: null });
  assert.equal(r.status, 409);
});

test("three strikes revoke the exam", { skip }, async () => {
  const c = client();
  await c.req("POST", "/api/auth/register", { name: "Strike Test", email: `e2e-s-${Date.now()}@example.test`, password: "correct-horse-1" });
  const { data } = await c.req("POST", "/api/exams/az-900/attempts");
  const id = data.attemptId;
  const claim = await c.req("POST", `/api/attempts/${id}/claim`);
  c.setToken(claim.data.token);
  for (const step of ["system", "workspace", "rules", "agreement"]) await c.req("POST", `/api/attempts/${id}/checkin`, { step });
  await c.req("POST", `/api/attempts/${id}/start`);
  let r;
  for (let i = 0; i < 3; i++) {
    r = await c.req("POST", `/api/attempts/${id}/heartbeat`, { events: [{ kind: "tab_hidden" }] });
    if (i < 2) await new Promise((res) => setTimeout(res, 5200)); // strikes within 5 s count once
  }
  assert.equal(r.data.status, "revoked");
  r = await c.req("GET", `/api/attempts/${id}/review`);
  assert.equal(r.status, 409, "no review for a revoked exam");
});

test("declining the agreement ends the session", { skip }, async () => {
  const c = client();
  await c.req("POST", "/api/auth/register", { name: "Decline Test", email: `e2e-d-${Date.now()}@example.test`, password: "correct-horse-1" });
  const { data } = await c.req("POST", "/api/exams/az-900/attempts");
  const id = data.attemptId;
  const claim = await c.req("POST", `/api/attempts/${id}/claim`);
  c.setToken(claim.data.token);
  const r = await c.req("POST", `/api/attempts/${id}/checkin`, { step: "agreement", accept: false });
  assert.equal(r.data.attempt.status, "abandoned");
});
