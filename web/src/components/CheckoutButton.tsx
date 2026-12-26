"use client";

import { useState } from "react";

/** Starts a Paystack checkout and sends the browser to Paystack's payment page. */
export function CheckoutButton({ plan, label, primary = true }: { plan: "monthly" | "lifetime"; label: string; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="space-y-2">
      <button
        className={`${primary ? "btn-primary" : "btn-secondary"} w-full py-2.5`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          const res = await fetch("/api/billing/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ plan }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.url) {
            setError(data.error || "Could not start the payment. Please try again.");
            setBusy(false);
            return;
          }
          window.location.assign(data.url);
        }}
      >
        {busy ? "Opening secure checkout…" : label}
      </button>
      {error && <p className="text-sm text-bad">{error}</p>}
    </div>
  );
}

export function ManageSubscriptionButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="space-y-2">
      <button
        className="btn-secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          const res = await fetch("/api/billing/manage", { method: "POST" });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.url) {
            setError(data.error || "Could not open the subscription page.");
            setBusy(false);
            return;
          }
          window.location.assign(data.url);
        }}
      >
        {busy ? "Opening…" : "Change card or cancel subscription"}
      </button>
      {error && <p className="text-sm text-bad">{error}</p>}
    </div>
  );
}
