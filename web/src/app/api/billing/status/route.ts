import { sql } from "@/lib/db";
import { apiUser, handle, json } from "@/lib/http";
import { getAccess } from "@/lib/billing";

export const GET = handle(async () => {
  const user = await apiUser();
  return json(await getAccess(sql, user.id));
});
