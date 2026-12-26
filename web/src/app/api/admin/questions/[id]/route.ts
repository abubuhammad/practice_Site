import { z } from "zod";
import { sql } from "@/lib/db";
import { apiAdmin, handle, HttpError, json, sameOrigin } from "@/lib/http";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/admin/questions/[id]">) => {
  sameOrigin(req);
  await apiAdmin();
  const { id } = await ctx.params;
  const { active } = z.object({ active: z.boolean() }).parse(await req.json());
  const rows = await sql`update questions set active = ${active} where id = ${Number(id)} returning id`;
  if (!rows.length) throw new HttpError(404, "Question not found");
  return json({ ok: true });
});

/** Deletes a question that no exam attempt has used. Used questions can only be deactivated. */
export const DELETE = handle(async (req: Request, ctx: RouteContext<"/api/admin/questions/[id]">) => {
  sameOrigin(req);
  await apiAdmin();
  const { id } = await ctx.params;
  const qid = Number(id);
  const [used] = await sql`select 1 from attempts where form -> 'items' @> ${sql.json([qid])} limit 1`;
  if (used) throw new HttpError(409, "This question has been used in exams, so it can only be deactivated.");
  const rows = await sql`delete from questions where id = ${qid} returning id`;
  if (!rows.length) throw new HttpError(404, "Question not found");
  return json({ ok: true });
});
