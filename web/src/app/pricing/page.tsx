import Link from "next/link";
import { CheckoutButton } from "@/components/CheckoutButton";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { currentUser } from "@/lib/auth";
import { FREE_EXAMS, naira, PRICES } from "@/lib/access";
import { getAccess } from "@/lib/billing";
import { sql } from "@/lib/db";

export const metadata = { title: "Pricing" };

export default async function PricingPage({ searchParams }: PageProps<"/pricing">) {
  const { reason } = await searchParams;
  const user = await currentUser();
  const access = user ? await getAccess(sql, user.id) : null;

  const cta = (plan: "monthly" | "lifetime", label: string, primary: boolean) => {
    if (!user)
      return (
        <Link href="/register?next=/pricing" className={`${primary ? "btn-primary" : "btn-secondary"} w-full py-2.5`}>
          Create an account
        </Link>
      );
    if (access?.kind === "admin") return <p className="text-sm text-muted">Admins have full access.</p>;
    if (access?.kind === "lifetime") return <p className="text-sm font-semibold text-ok">You have lifetime access.</p>;
    if (plan === "monthly" && access?.kind === "monthly" && access.renews)
      return (
        <p className="text-sm font-semibold text-ok">
          Subscribed. <Link href="/account" className="font-normal text-brand hover:underline">Manage</Link>
        </p>
      );
    return <CheckoutButton plan={plan} label={label} primary={primary} />;
  };

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12">
        <h1 className="text-center text-3xl font-semibold">Pricing</h1>
        <p className="mx-auto mt-3 max-w-2xl text-center text-muted">
          Every account gets {FREE_EXAMS === 1 ? "one full practice exam" : `${FREE_EXAMS} full practice exams`} free. After
          that, choose a monthly subscription or pay once for lifetime access.
        </p>
        {reason === "free_used" && (
          <p className="mx-auto mt-6 max-w-2xl rounded-md border border-warn/40 bg-amber-50 p-3 text-center text-sm">
            You have used your free exam. Choose a plan below to keep practising.
          </p>
        )}

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <section className="card flex flex-col p-6">
            <h2 className="text-lg font-semibold">Free</h2>
            <p className="mt-2 text-3xl font-semibold">{naira(0)}</p>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              <li>One full practice exam, any exam</li>
              <li>Score report by skill area</li>
              <li>Answer review with explanations</li>
            </ul>
            <div className="mt-6">
              {!user ? (
                <Link href="/register" className="btn-secondary w-full py-2.5">
                  Start free
                </Link>
              ) : access?.kind === "free" ? (
                <Link href="/dashboard" className="btn-secondary w-full py-2.5">
                  Take your free exam
                </Link>
              ) : (
                <p className="text-sm text-muted">{access?.freeLeft ? "Free exam available" : "Free exam used"}</p>
              )}
            </div>
          </section>

          <section className="card flex flex-col border-brand p-6 ring-2 ring-brand">
            <h2 className="text-lg font-semibold">Monthly</h2>
            <p className="mt-2 text-3xl font-semibold">
              {naira(PRICES.monthly)}
              <span className="text-base font-normal text-muted"> / month</span>
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              <li>Unlimited practice exams</li>
              <li>All exams on the site</li>
              <li>Renews every month by card</li>
              <li>Cancel any time; access runs to the end of the month you paid for</li>
            </ul>
            <div className="mt-6">{cta("monthly", `Subscribe for ${naira(PRICES.monthly)}/month`, true)}</div>
          </section>

          <section className="card flex flex-col p-6">
            <h2 className="text-lg font-semibold">Lifetime</h2>
            <p className="mt-2 text-3xl font-semibold">
              {naira(PRICES.lifetime)}
              <span className="text-base font-normal text-muted"> once</span>
            </p>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              <li>Unlimited practice exams, for good</li>
              <li>All exams on the site, including new ones</li>
              <li>One payment, nothing to renew</li>
            </ul>
            <div className="mt-6">{cta("lifetime", `Pay ${naira(PRICES.lifetime)} once`, false)}</div>
          </section>
        </div>

        <p className="mt-8 text-center text-xs text-muted">
          Payments are processed securely by Paystack. Card, bank transfer and USSD are accepted for one-time payments;
          subscriptions renew by card. Prices in Nigerian naira.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
