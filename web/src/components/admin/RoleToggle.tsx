"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RoleToggle({ id, role, self }: { id: number; role: string; self: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <select
      className="rounded-sm border border-line px-2 py-1"
      value={role}
      disabled={busy || self}
      onChange={async (e) => {
        if (e.target.value === "admin" && !confirm("Give this user full admin access?")) return;
        setBusy(true);
        const res = await fetch(`/api/admin/users/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: e.target.value }),
        });
        if (!res.ok) alert((await res.json().catch(() => ({}))).error || "Could not change the role.");
        setBusy(false);
        router.refresh();
      }}
    >
      <option value="candidate">Candidate</option>
      <option value="admin">Admin</option>
    </select>
  );
}
