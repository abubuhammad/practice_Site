import { requireAdminPage } from "@/lib/auth";
import Link from "next/link";
import { naira } from "@/lib/access";
import { PAYMENT_KIND_LABEL } from "@/lib/billing";
import { sql } from "@/lib/db";
import { paymentsEnabled } from "@/lib/paystack";

export default async function AdminPayments() {
  await requireAdminPage(); // before any query (see users/page.tsx)
  const rows = await sql<
    { id: number; user_id: number; name: string; email: string; reference: string; kind: string; amount_kobo: number; status: string; channel: string | null; paid_at: Date | null; created_at: Date }[]
  >`
    select p.id::int, p.user_id::int, u.name, u.email, p.reference, p.kind, p.amount_kobo, p.status, p.channel, p.paid_at, p.created_at
    from payments p join users u on u.id = p.user_id
    order by p.created_at desc limit 300`;
  return (
    <div>
      <h1 className="text-2xl font-semibold">Payments</h1>
      {!paymentsEnabled() && (
        <p className="mt-3 rounded-md border border-warn/40 bg-amber-50 p-3 text-sm">
          Paystack is not connected: set PAYSTACK_SECRET_KEY in the hosting settings. Until then, candidates cannot pay.
        </p>
      )}
      <p className="mt-2 text-sm text-muted">
        Pending rows are checkouts that were opened but not (yet) paid. Webhook URL for Paystack: <code>/api/paystack/webhook</code> on
        this site.
      </p>
      <div className="card mt-4 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-wash text-left">
            <tr>
              <th className="px-4 py-2">Date</th>
              <th className="px-4 py-2">Candidate</th>
              <th className="px-4 py-2">Item</th>
              <th className="px-4 py-2">Amount</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Channel</th>
              <th className="px-4 py-2">Reference</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-line">
                <td className="px-4 py-2 whitespace-nowrap">
                  {new Date(p.paid_at ?? p.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                </td>
                <td className="px-4 py-2">
                  {p.name}
                  <span className="block text-xs text-muted">{p.email}</span>
                </td>
                <td className="px-4 py-2">{PAYMENT_KIND_LABEL[p.kind] ?? p.kind}</td>
                <td className="px-4 py-2">{naira(p.amount_kobo / 100)}</td>
                <td className={`px-4 py-2 ${p.status === "success" ? "text-ok" : p.status === "failed" ? "text-bad" : "text-muted"}`}>
                  {p.status === "success" ? "Paid" : p.status === "failed" ? "Failed" : "Pending"}
                </td>
                <td className="px-4 py-2">{p.channel ?? "—"}</td>
                <td className="px-4 py-2 font-mono text-xs">{p.reference}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-4 text-sm text-muted">No payments yet.</p>}
      </div>
      <p className="mt-4 text-sm">
        <Link href="/admin/users" className="text-brand hover:underline">
          Give or remove access on the Users page
        </Link>
      </p>
    </div>
  );
}
