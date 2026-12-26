import { z } from "zod";
import { sql } from "@/lib/db";
import { apiAdmin, handle, HttpError, json, sameOrigin } from "@/lib/http";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/admin/users/[id]">) => {
  sameOrigin(req);
  const me = await apiAdmin();
  const { id } = await ctx.params;
  const { role } = z.object({ role: z.enum(["candidate", "admin"]) }).parse(await req.json());
  if (Number(id) === me.id && role !== "admin") throw new HttpError(400, "You cannot remove your own admin role.");
  const rows = await sql`update users set role = ${role} where id = ${Number(id)} returning id`;
  if (!rows.length) throw new HttpError(404, "User not found");
  return json({ ok: true });
});
