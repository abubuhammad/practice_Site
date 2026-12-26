import { sql } from "@/lib/db";
import { apiAdmin, handle, HttpError, json, sameOrigin } from "@/lib/http";
import { examAsContent } from "@/lib/admin";
import { importContent } from "@/lib/importer";
import { ExamInput } from "@/lib/question-schema";

/** The exam in the import format (export). */
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/admin/exams/[code]">) => {
  await apiAdmin();
  const { code } = await ctx.params;
  const content = await examAsContent(code);
  if (!content) throw new HttpError(404, "Exam not found");
  return json(content);
});

/** Updates exam settings. The code cannot change here. */
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/admin/exams/[code]">) => {
  sameOrigin(req);
  await apiAdmin();
  const { code } = await ctx.params;
  const content = await examAsContent(code);
  if (!content) throw new HttpError(404, "Exam not found");
  const exam = ExamInput.parse({ ...(await req.json()), code: content.exam.code });
  if (exam.seatMinutes < exam.durationMinutes) throw new HttpError(400, "Seat time must be at least the exam time.");
  const report = await importContent(sql, { exam, caseStudies: content.caseStudies, questions: [] });
  if (report.errors.length) throw new HttpError(400, report.errors[0]);
  return json({ ok: true });
});
