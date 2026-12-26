import { AccessControl } from "@/components/admin/AccessControl";
import { RoleToggle } from "@/components/admin/RoleToggle";
import { accessFor } from "@/lib/access";
import { requireAdminPage } from "@/lib/auth";
import { sql } from "@/lib/db";

export default async function AdminUsers() {
  // check here too, before any query: a redirect from the layout alone left the response hanging
  const me = await requireAdminPage();
  const users = await sql<{ id: number; name: string; email: string; role: string; created_at: Date; attempts: number; best: number | null; access_lifetime: boolean; access_until: Date | null; subscription_status: string | null; started: number }[]>`
    select u.id::int, u.name, u.email, u.role, u.created_at,
           count(a.id)::int as attempts, max(a.score) as best,
           u.access_lifetime, u.access_until, u.subscription_status,
           count(a.id) filter (where a.started_at is not null)::int as started
    from users u left join attempts a on a.user_id = u.id
    group by u.id order by u.created_at desc limit 500`;
  return (
    <div>
      <h1 className="text-2xl font-semibold">Users</h1>
      <div className="card mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-wash text-left">
            <tr>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Email</th>
              <th className="px-4 py-2">Joined</th>
              <th className="px-4 py-2">Sessions</th>
              <th className="px-4 py-2">Best score</th>
              <th className="px-4 py-2">Plan</th>
              <th className="px-4 py-2">Access</th>
              <th className="px-4 py-2">Role</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-line">
                <td className="px-4 py-2">{u.name}</td>
                <td className="px-4 py-2">{u.email}</td>
                <td className="px-4 py-2">{new Date(u.created_at).toLocaleDateString("en-GB")}</td>
                <td className="px-4 py-2">{u.attempts}</td>
                <td className="px-4 py-2">{u.best ?? "—"}</td>
                <td className="px-4 py-2">{planLabel(u)}</td>
                <td className="px-4 py-2">
                  <AccessControl id={u.id} />
                </td>
                <td className="px-4 py-2">
                  <RoleToggle id={u.id} role={u.role} self={u.id === me?.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function planLabel(u: Parameters<typeof accessFor>[0]) {
  const a = accessFor(u);
  if (a.kind === "admin") return "Admin";
  if (a.kind === "lifetime") return "Lifetime";
  if (a.kind === "monthly")
    return `Monthly to ${a.until!.toLocaleDateString("en-GB")}${a.renews ? "" : " (not renewing)"}`;
  return a.kind === "free" ? "Free (unused)" : "Free (used)";
}
