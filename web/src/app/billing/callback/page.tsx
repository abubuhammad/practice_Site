import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { requireUser } from "@/lib/auth";
import { verifyAndApply } from "@/lib/billing";

export const metadata = { title: "Payment" };

/** Paystack sends the candidate here after checkout, with ?reference=… */
export default async function BillingCallback({ searchParams }: PageProps<"/billing/callback">) {
  const sp = await searchParams;
  const reference = typeof sp.reference === "string" ? sp.reference : typeof sp.trxref === "string" ? sp.trxref : "";
  const user = await requireUser(`/billing/callback?reference=${encodeURIComponent(reference)}`);

  let outcome: "ok" | "pending" | "failed" | "unknown" = "unknown";
  let kind = "";
  if (reference) {
    try {
      const r = await verifyAndApply(reference, user.id);
      kind = "kind" in r ? (r.kind ?? "") : "";
      outcome = r.status === "granted" || r.status === "already" ? "ok" : r.status === "pending" ? "pending" : r.status === "failed" ? "failed" : "unknown";
    } catch {
      outcome = "pending";
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-16 text-center">
        {outcome === "ok" ? (
          <>
            <h1 className="text-3xl font-semibold text-ok">Payment received</h1>
            <p className="mt-3 text-muted">
              {kind === "lifetime"
                ? "You now have lifetime access to every exam."
                : "Your monthly subscription is active. It renews automatically each month until you cancel."}
            </p>
            <Link href="/dashboard" className="btn-primary mt-8 inline-flex px-6 py-2.5">
              Go to my exams
            </Link>
          </>
        ) : outcome === "pending" ? (
          <>
            <h1 className="text-3xl font-semibold">Payment being confirmed</h1>
            <p className="mt-3 text-muted">
              We have not received confirmation from Paystack yet. This usually takes less than a minute. Refresh this page,
              or check your account page shortly.
            </p>
            <Link href="/account" className="btn-secondary mt-8 inline-flex px-6 py-2.5">
              My account
            </Link>
          </>
        ) : outcome === "failed" ? (
          <>
            <h1 className="text-3xl font-semibold text-bad">Payment not completed</h1>
            <p className="mt-3 text-muted">The payment did not go through and you have not been charged for access. You can try again.</p>
            <Link href="/pricing" className="btn-primary mt-8 inline-flex px-6 py-2.5">
              Back to pricing
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-3xl font-semibold">Payment not found</h1>
            <p className="mt-3 text-muted">We could not match this payment to your account.</p>
            <Link href="/pricing" className="btn-primary mt-8 inline-flex px-6 py-2.5">
              Back to pricing
            </Link>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
