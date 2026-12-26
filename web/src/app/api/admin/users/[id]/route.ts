import { randomBytes } from "node:crypto";
import { z } from "zod";
import { sql } from "@/lib/db";
import { apiAdmin, handle, HttpError, json, sameOrigin } from "@/lib/http";

const Body = z.union([
  z.object({ role: z.enum(["candidate", "admin"]) }),
  // month: add 30 days of access; lifetime: lifetime access; none: remove access given here or bought
  z.object({ access: z.enum(["month", "lifetime", "none"]) }),
]);

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/admin/users/[id]">) => {
  sameOrigin(req);
  const me = await apiAdmin();
  const userId = Number((await ctx.params).id);
  const body = Body.parse(await req.json());

  if ("role" in body) {
    if (userId === me.id && body.role !== "admin") throw new HttpError(400, "You cannot remove your own admin role.");
    const rows = await sql`update users set role = ${body.role} where id = ${userId} returning id`;
    if (!rows.length) throw new HttpError(404, "User not found");
    return json({ ok: true });
  }

  await sql.begin(async (tx) => {
    const rows =
      body.access === "month"
        ? await tx`update users set access_until = greatest(coalesce(access_until, now()), now()) + interval '30 days'
                   where id = ${userId} returning id`
        : body.access === "lifetime"
          ? await tx`update users set access_lifetime = true where id = ${userId} returning id`
          : await tx`update users set access_lifetime = false, access_until = null where id = ${userId} returning id`;
    if (!rows.length) throw new HttpError(404, "User not found");
    await tx`
      insert into payments (user_id, reference, kind, amount_kobo, status, paid_at, detail)
      values (${userId}, ${`grant_${userId}_${randomBytes(6).toString("hex")}`}, 'grant', 0, 'success', now(),
              ${tx.json({ access: body.access, by: me.id })})`;
  });
  return json({ ok: true });
});
