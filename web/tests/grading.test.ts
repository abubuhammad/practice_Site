import { test } from "node:test";
import assert from "node:assert/strict";
import { gradeAttempt, gradeOne, isAnswered, pointsFor, scaledScore } from "../src/lib/grading.ts";
import { checkQuestion, QuestionInput, toStored } from "../src/lib/question-schema.ts";

test("single choice: one point for the right option, none otherwise", () => {
  assert.equal(gradeOne("single", {}, { correct: "b" }, "b"), 1);
  assert.equal(gradeOne("single", {}, { correct: "b" }, "a"), 0);
  assert.equal(gradeOne("single", {}, { correct: "b" }, undefined), 0);
});

test("multiple answer: one point per correct selection, extra picks ignored", () => {
  const content = { select: 2 };
  assert.equal(pointsFor("multi", content), 2);
  assert.equal(gradeOne("multi", content, { correct: ["a", "c"] }, ["a", "c"]), 2);
  assert.equal(gradeOne("multi", content, { correct: ["a", "c"] }, ["a", "b"]), 1);
  // only the first `select` choices count, so choosing everything cannot game the score
  assert.equal(gradeOne("multi", content, { correct: ["a", "c"] }, ["b", "d", "a", "c"]), 0);
});

test("yes/no: one point per statement", () => {
  const content = { statements: [{ id: "s1", text: "" }, { id: "s2", text: "" }, { id: "s3", text: "" }] };
  assert.equal(pointsFor("yesno", content), 3);
  assert.equal(gradeOne("yesno", content, { values: { s1: true, s2: false, s3: true } }, { s1: true, s2: true, s3: true }), 2);
  assert.equal(isAnswered("yesno", content, { s1: true }), false);
});

test("build list is all or nothing", () => {
  assert.equal(gradeOne("order", {}, { sequence: ["a", "b", "c"] }, ["a", "b", "c"]), 1);
  assert.equal(gradeOne("order", {}, { sequence: ["a", "b", "c"] }, ["a", "c", "b"]), 0);
  assert.equal(gradeOne("order", {}, { sequence: ["a", "b", "c"] }, ["a", "b"]), 0);
});

test("match and dropdown: one point per target", () => {
  const key = { map: { t1: "x", t2: "y" } };
  assert.equal(gradeOne("match", { targets: [{ id: "t1", text: "" }, { id: "t2", text: "" }] }, key, { t1: "x", t2: "x" }), 1);
  assert.equal(gradeOne("dropdown", { slots: { t1: { options: [] }, t2: { options: [] } } }, key, { t1: "x", t2: "y" }), 2);
});

test("scaled score runs 1 to 1000", () => {
  assert.equal(scaledScore(0, 50), 1);
  assert.equal(scaledScore(50, 50), 1000);
  assert.equal(scaledScore(35, 50), 700);
  assert.equal(scaledScore(0, 0), 1);
});

test("attempt grading reports pass/fail and skill areas", () => {
  const domains = [
    { key: "d1", name: "One", min: 50, max: 50 },
    { key: "d2", name: "Two", min: 50, max: 50 },
  ];
  const qs = [
    { id: 1, type: "single" as const, content: {}, answer: { correct: "a" }, domain_key: "d1" },
    { id: 2, type: "single" as const, content: {}, answer: { correct: "a" }, domain_key: "d2" },
    { id: 3, type: "multi" as const, content: { select: 2 }, answer: { correct: ["a", "b"] }, domain_key: "d2" },
  ];
  const r = gradeAttempt(qs, { "1": "a", "2": "b", "3": ["a", "b"] }, domains, 700, false);
  assert.equal(r.earned, 3);
  assert.equal(r.possible, 4);
  assert.equal(r.score, 750);
  assert.equal(r.passed, true);
  assert.deepEqual(
    r.domains.map((d) => [d.key, d.percent]),
    [
      ["d1", 100],
      ["d2", 67],
    ],
  );
});

test("question checker catches broken answer keys", () => {
  const q = QuestionInput.parse({
    ref: "x",
    domain: "d1",
    type: "single",
    stem: "Q?",
    options: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
    ],
    correct: "z",
  });
  assert.deepEqual(checkQuestion(q, new Set(["d1"])), ["correct is not one of the options"]);
  const dd = QuestionInput.parse({
    ref: "y",
    domain: "d1",
    type: "dropdown",
    stem: "Q?",
    template: "Use [[s1]].",
    slots: { s1: { options: ["one", "two"] } },
    map: { s1: "three" },
  });
  assert.deepEqual(checkQuestion(dd, new Set(["d1"])), ["slot s1: answer is not one of its options"]);
});

test("stored content never contains the answer", () => {
  const q = QuestionInput.parse({
    ref: "m",
    domain: "d1",
    type: "multi",
    stem: "Q?",
    options: [
      { id: "a", text: "A" },
      { id: "b", text: "B" },
      { id: "c", text: "C" },
    ],
    correct: ["a", "b"],
  });
  const { content, answer } = toStored(q);
  assert.equal(JSON.stringify(content).includes("correct"), false);
  assert.deepEqual(answer, { correct: ["a", "b"] });
  assert.equal((content as { select: number }).select, 2);
});
