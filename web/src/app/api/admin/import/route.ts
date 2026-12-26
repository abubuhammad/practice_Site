import { sql } from "@/lib/db";
import { apiAdmin, handle, json, sameOrigin } from "@/lib/http";
import { importContent } from "@/lib/importer";

/** Imports (or dry-runs) a whole content file: exam, case studies and questions. */
export const POST = handle(async (req: Request) => {
  sameOrigin(req);
  await apiAdmin();
  const body = (await req.json()) as { content: unknown; dryRun?: boolean };
  const report = await importContent(sql, body.content, { dryRun: !!body.dryRun });
  return json(report, report.errors.length ? 400 : 200);
});
