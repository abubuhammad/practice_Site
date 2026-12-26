import type { AttemptResult, Domain, DomainResult, QuestionContent, QuestionType, Response } from "./types";

type Key = Record<string, unknown>;

/**
 * Points a question is worth, following the published Microsoft rules:
 * one point per correct component on multi-part questions, otherwise one point.
 */
export function pointsFor(type: QuestionType, content: QuestionContent): number {
  switch (type) {
    case "multi":
      return content.select ?? 1;
    case "yesno":
      return content.statements?.length ?? 1;
    case "match":
      return content.targets?.length ?? 1;
    case "dropdown":
      return Object.keys(content.slots ?? {}).length || 1;
    default:
      return 1;
  }
}

/** Points earned. Wrong answers are never penalised. */
export function gradeOne(type: QuestionType, content: QuestionContent, answer: Key, response: Response | undefined): number {
  if (response === undefined || response === null) return 0;
  switch (type) {
    case "single":
    case "solution":
      return typeof response === "string" && response === answer.correct ? 1 : 0;
    case "multi": {
      if (!Array.isArray(response)) return 0;
      const correct = new Set(answer.correct as string[]);
      const chosen = [...new Set(response)].slice(0, content.select ?? correct.size);
      return chosen.filter((c) => correct.has(c)).length;
    }
    case "yesno": {
      if (typeof response !== "object" || Array.isArray(response)) return 0;
      const values = answer.values as Record<string, boolean>;
      return Object.entries(values).filter(([id, v]) => (response as Record<string, boolean>)[id] === v).length;
    }
    case "order": {
      if (!Array.isArray(response)) return 0;
      const seq = answer.sequence as string[];
      return response.length === seq.length && seq.every((id, i) => response[i] === id) ? 1 : 0;
    }
    case "match":
    case "dropdown": {
      if (typeof response !== "object" || Array.isArray(response)) return 0;
      const map = answer.map as Record<string, string>;
      return Object.entries(map).filter(([k, v]) => (response as Record<string, string>)[k] === v).length;
    }
  }
}

export function isAnswered(type: QuestionType, content: QuestionContent, response: Response | undefined): boolean {
  if (response === undefined || response === null) return false;
  switch (type) {
    case "single":
    case "solution":
      return typeof response === "string" && response !== "";
    case "multi":
      return Array.isArray(response) && response.length > 0;
    case "order":
      return Array.isArray(response) && response.length > 0;
    case "yesno":
      return Object.keys(response as object).length >= (content.statements?.length ?? 1);
    case "match":
      return Object.keys(response as object).length > 0;
    case "dropdown":
      return Object.keys(response as object).length >= Object.keys(content.slots ?? {}).length;
  }
}

/**
 * Microsoft reports a scaled score from 1 to 1,000 and does not publish the scale.
 * This simulator maps the share of points earned linearly onto that range.
 */
export function scaledScore(earned: number, possible: number): number {
  if (possible <= 0) return 1;
  return Math.max(1, Math.round((earned / possible) * 1000));
}

export type GradableQuestion = {
  id: number;
  type: QuestionType;
  content: QuestionContent;
  answer: Key;
  domain_key: string;
};

export function gradeAttempt(
  questions: GradableQuestion[],
  responses: Record<string, Response>,
  domains: Domain[],
  passingScore: number,
  expired: boolean,
): AttemptResult & { perQuestion: Record<string, { earned: number; possible: number }> } {
  const byDomain = new Map<string, DomainResult>(
    domains.map((d) => [d.key, { key: d.key, name: d.name, earned: 0, possible: 0, percent: 0 }]),
  );
  const perQuestion: Record<string, { earned: number; possible: number }> = {};
  let earned = 0;
  let possible = 0;
  let answered = 0;
  for (const q of questions) {
    const r = responses[String(q.id)];
    const p = pointsFor(q.type, q.content);
    const e = gradeOne(q.type, q.content, q.answer, r);
    if (isAnswered(q.type, q.content, r)) answered++;
    perQuestion[q.id] = { earned: e, possible: p };
    earned += e;
    possible += p;
    const d = byDomain.get(q.domain_key);
    if (d) {
      d.earned += e;
      d.possible += p;
    }
  }
  const domainResults = [...byDomain.values()]
    .filter((d) => d.possible > 0)
    .map((d) => ({ ...d, percent: Math.round((d.earned / d.possible) * 100) }));
  const score = scaledScore(earned, possible);
  return {
    score,
    passed: score >= passingScore,
    earned,
    possible,
    answered,
    total: questions.length,
    domains: domainResults,
    expired,
    perQuestion,
  };
}
