import Link from "next/link";
import { ManageSubscriptionButton } from "@/components/CheckoutButton";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { requireUser } from "@/lib/auth";
import { naira } from "@/lib/access";
import { getAccess, PAYMENT_KIND_LABEL, paymentsFor } from "@/lib/billing";
import { sql } from "@/lib/db";

export const metadata = { title: "My account" };

const date = (d: Date | string) => new Date(d).toLocaleDateString("en-GB", { dateStyle: "medium" });

export default async function AccountPage() {
  const user = await requireUser("/account");
  const [access, payments, [sub]] = await Promise.all([
    getAccess(sql, user.id),
    paymentsFor(user.id),
    sql<{ subscription_code: string | null; subscription_status: string | null }[]>`
      select subscription_code, subscription_status from users where id = ${user.id}`,
  ]);
  // with no current access, a stored end date means the subscription has ended
  const monthlyOver = Boolean(access.until);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
        <h1 className="text-3xl font-semibold">My account</h1>
        <p className="mt-1 text-muted">
          {user.name} · {user.email}
        </p>

        <section className="card mt-8 p-6">
          <h2 className="text-lg font-semibold">Plan</h2>
          {access.kind === "admin" ? (
            <p className="mt-2">Admin: full access.</p>
          ) : access.kind === "lifetime" ? (
            <p className="mt-2">
              <span className="font-semibold text-ok">Lifetime access.</span> Every exam, with nothing to renew.
            </p>
          ) : access.kind === "monthly" ? (
            <div className="mt-2 space-y-3">
              <p>
                <span className="font-semibold text-ok">Monthly subscription.</span>{" "}
                {access.renews
                  ? `Renews on ${date(access.until!)}.`
                  : `Access until ${date(access.until!)}. It will not renew.`}
                {sub?.subscription_status === "attention" && (
                  <span className="block text-sm text-bad">The last renewal payment failed. Update your card to keep access.</span>
                )}
              </p>
              {sub?.subscription_code && <ManageSubscriptionButton />}
            </div>
          ) : access.kind === "free" ? (
            <div className="mt-2 space-y-3">
              <p>Free account: you have one free exam to use.</p>
              <Link href="/pricing" className="text-brand hover:underline">
                See plans
              </Link>
            </div>
          ) : (
            <div className="mt-2 space-y-3">
              <p>
                {monthlyOver ? `Your subscription ended on ${date(access.until!)}.` : "You have used your free exam."} Choose a plan
                to take more exams.
              </p>
              <Link href="/pricing" className="btn-primary inline-flex px-5 py-2">
                See plans
              </Link>
            </div>
          )}
        </section>

        <section className="mt-8">
          <h2 className="text-lg font-semibold">Payments</h2>
          {payments.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No payments yet.</p>
          ) : (
            <div className="card mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-wash text-left">
                  <tr>
                    <th className="px-4 py-2">Date</th>
                    <th className="px-4 py-2">Item</th>
                    <th className="px-4 py-2">Amount</th>
                    <th className="px-4 py-2">Status</th>
                    <th className="px-4 py-2">Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="border-t border-line">
                      <td className="px-4 py-2">{date(p.paid_at ?? p.created_at)}</td>
                      <td className="px-4 py-2">{PAYMENT_KIND_LABEL[p.kind] ?? p.kind}</td>
                      <td className="px-4 py-2">{naira(p.amount_kobo / 100)}</td>
                      <td className={`px-4 py-2 ${p.status === "success" ? "text-ok" : "text-bad"}`}>
                        {p.status === "success" ? "Paid" : "Failed"}
                      </td>
                      <td className="px-4 py-2 font-mono text-xs">{p.reference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
