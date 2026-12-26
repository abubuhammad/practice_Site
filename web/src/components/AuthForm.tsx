"use client";

import Link from "next/link";
import { useState } from "react";

export function AuthForm({ mode, next }: { mode: "login" | "register"; next?: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const res = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Something went wrong. Try again.");
      setBusy(false);
      return;
    }
    // only same-site paths
    window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  }

  return (
    <form onSubmit={submit} className="card mx-auto w-full max-w-md space-y-4 p-6">
      <h1 className="text-2xl font-semibold">{mode === "login" ? "Sign in" : "Create your account"}</h1>
      {mode === "register" && (
        <div>
          <label className="label" htmlFor="name">
            Full name (as on your ID)
          </label>
          <input id="name" name="name" className="input" required minLength={2} autoComplete="name" />
        </div>
      )}
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input id="email" name="email" type="email" className="input" required autoComplete="email" />
      </div>
      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          className="input"
          required
          minLength={mode === "register" ? 8 : 1}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
        />
      </div>
      {error && <p className="rounded-sm bg-red-50 px-3 py-2 text-sm text-bad">{error}</p>}
      <button className="btn-primary w-full py-2.5" disabled={busy}>
        {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
      </button>
      <p className="text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            New here?{" "}
            <Link className="text-brand hover:underline" href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already registered?{" "}
            <Link className="text-brand hover:underline" href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`}>
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
