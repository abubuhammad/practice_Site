import { z } from "zod";
import { sql } from "@/lib/db";
import { checkPassword, isAdminEmail, startSession } from "@/lib/auth";
import { handle, HttpError, json, sameOrigin } from "@/lib/http";

const Body = z.object({
  email: z.string().trim().toLowerCase().max(200),
  password: z.string().max(200),
});

export const POST = handle(async (req: Request) => {
  sameOrigin(req);
  const body = Body.parse(await req.json());
  const [u] = await sql<{ id: number; password_hash: string; role: string; email: string }[]>`
    select id::int, password_hash, role, email from users where email = ${body.email}`;
  if (!u || !(await checkPassword(body.password, u.password_hash))) {
    throw new HttpError(401, "The email or password is incorrect.");
  }
  if (u.role !== "admin" && isAdminEmail(u.email)) {
    await sql`update users set role = 'admin' where id = ${u.id}`;
  }
  await startSession(u.id);
  return json({ ok: true });
});
