import { RoleToggle } from "@/components/admin/RoleToggle";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export default async function AdminUsers() {
  const me = await currentUser();
  const users = await sql<{ id: number; name: string; email: string; role: string; created_at: Date; attempts: number; best: number | null }[]>`
    select u.id::int, u.name, u.email, u.role, u.created_at,
           count(a.id)::int as attempts, max(a.score) as best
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
