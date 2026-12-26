"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const CONFIRM: Record<string, string> = {
  month: "Give this user 30 days of access at no charge?",
  lifetime: "Give this user lifetime access at no charge?",
  none: "Remove this user's paid access? This does not cancel a Paystack subscription or refund anything.",
};

export function AccessControl({ id }: { id: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <select
      className="rounded-sm border border-line px-2 py-1"
      value=""
      disabled={busy}
      onChange={async (e) => {
        const access = e.target.value;
        if (!access || !confirm(CONFIRM[access])) return;
        setBusy(true);
        const res = await fetch(`/api/admin/users/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ access }),
        });
        if (!res.ok) alert((await res.json().catch(() => ({}))).error || "Could not change access.");
        setBusy(false);
        router.refresh();
      }}
    >
      <option value="">Change…</option>
      <option value="month">Give 30 days</option>
      <option value="lifetime">Give lifetime</option>
      <option value="none">Remove access</option>
    </select>
  );
}
