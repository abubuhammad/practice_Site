import { handle, HttpError, json } from "@/lib/http";
import { withAttempt } from "@/lib/attempt-route";
import { publicQuestions } from "@/lib/attempts";
import { gradeOne, pointsFor } from "@/lib/grading";
import type { Form, QuestionContent, QuestionType } from "@/lib/types";

/** Practice review: the answer key and explanations, only after the exam is scored. */
export const GET = handle(async (req: Request, ctx: RouteContext<"/api/attempts/[id]/review">) => {
  const { id } = await ctx.params;
  return json(
    await withAttempt(
      req,
      id,
      async ({ tx, a }) => {
        if (a.status !== "submitted" && a.status !== "expired") throw new HttpError(409, "The review opens after the exam is scored.");
        const form = a.form as Form;
        const { questions, caseStudies } = await publicQuestions(tx, form);
        const keys = await tx<{ id: number; type: QuestionType; content: QuestionContent; answer: Record<string, unknown>; explanation: string; reference_url: string; domain_key: string }[]>`
          select id::int, type, content, answer, explanation, reference_url, domain_key from questions where id = any(${form.items})`;
        const byId = new Map(keys.map((k) => [k.id, k]));
        return {
          caseStudies,
          items: questions.map((q, i) => {
            const k = byId.get(q.id);
            const response = a.responses[String(q.id)];
            return {
              index: i,
              question: q,
              response: response ?? null,
              answer: k?.answer ?? null,
              explanation: k?.explanation ?? "",
              referenceUrl: k?.reference_url ?? "",
              domainKey: k?.domain_key ?? "",
              earned: k ? gradeOne(k.type, k.content, k.answer, response) : 0,
              possible: k ? pointsFor(k.type, k.content) : q.points,
              flagged: a.flags.includes(i),
            };
          }),
        };
      },
      { checkToken: false },
    ),
  );
});
