import { sql } from "@/lib/db";
import { apiAdmin, handle, HttpError, json, sameOrigin } from "@/lib/http";
import { examAsContent } from "@/lib/admin";
import { importContent } from "@/lib/importer";

/** Creates or updates one question (by ref) in the import format. */
export const POST = handle(async (req: Request) => {
  sameOrigin(req);
  await apiAdmin();
  const body = (await req.json()) as { examCode?: string; question?: unknown };
  if (!body.examCode || !body.question) throw new HttpError(400, "examCode and question are required");
  const content = await examAsContent(body.examCode);
  if (!content) throw new HttpError(404, "Exam not found");
  const report = await importContent(sql, { exam: content.exam, caseStudies: content.caseStudies, questions: [body.question] });
  if (report.errors.length) throw new HttpError(400, report.errors.join("; "));
  return json({ ok: true, created: report.created, updated: report.updated });
});
