"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function StartExamButton({ code }: { code: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="space-y-2">
      <button
        className="btn-primary w-full py-2.5"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          const res = await fetch(`/api/exams/${encodeURIComponent(code)}/attempts`, { method: "POST" });
          const data = await res.json().catch(() => ({}));
          if (res.status === 402) {
            router.push("/pricing?reason=free_used");
            return;
          }
          if (!res.ok) {
            setError(data.error || "Could not start the exam.");
            setBusy(false);
            return;
          }
          router.push(`/exam/${data.attemptId}`);
        }}
      >
        {busy ? "Preparing…" : "Begin check-in"}
      </button>
      {error && <p className="text-sm text-bad">{error}</p>}
    </div>
  );
}
