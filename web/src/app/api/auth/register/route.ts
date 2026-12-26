import { z } from "zod";
import { sql } from "@/lib/db";
import { hashPassword, isAdminEmail, startSession } from "@/lib/auth";
import { handle, HttpError, json, sameOrigin } from "@/lib/http";

const Body = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
  password: z.string().min(8, "Use at least 8 characters for your password").max(200),
});

export const POST = handle(async (req: Request) => {
  sameOrigin(req);
  const body = Body.parse(await req.json());
  const [exists] = await sql`select 1 from users where email = ${body.email}`;
  if (exists) throw new HttpError(409, "An account with this email already exists. Sign in instead.");
  const role = isAdminEmail(body.email) ? "admin" : "candidate";
  const [u] = await sql<{ id: number }[]>`
    insert into users (email, name, password_hash, role)
    values (${body.email}, ${body.name}, ${await hashPassword(body.password)}, ${role})
    returning id::int`;
  await startSession(u.id);
  return json({ ok: true });
});
