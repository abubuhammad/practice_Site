import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { requireUser } from "@/lib/auth";
import { attemptsForUser, LEVEL_LABEL, listExams, STATUS_LABEL } from "@/lib/queries";
import { getAccess } from "@/lib/billing";
import { sql } from "@/lib/db";

export const metadata = { title: "My exams" };

export default async function Dashboard() {
  const user = await requireUser("/dashboard");
  const [exams, attempts, access] = await Promise.all([
    listExams(user.role === "admin"),
    attemptsForUser(user.id),
    getAccess(sql, user.id),
  ]);
  const until = access.until ? new Date(access.until).toLocaleDateString("en-GB", { dateStyle: "medium" }) : "";
  const open = attempts.find((a) => a.status === "checkin" || a.status === "in_progress");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <h1 className="text-3xl font-semibold">Welcome, {user.name.split(" ")[0]}</h1>
        <p className="mt-2 text-sm">
          {access.kind === "admin" ? (
            <span className="text-muted">Admin: full access.</span>
          ) : access.kind === "lifetime" ? (
            <span className="text-ok">Lifetime access to every exam.</span>
          ) : access.kind === "monthly" ? (
            <span className="text-ok">
              Monthly subscription, {access.renews ? `renews ${until}` : `access until ${until}`}.
            </span>
          ) : access.kind === "free" ? (
            <span>
              You have <strong>one free exam</strong>.{" "}
              <Link href="/pricing" className="text-brand hover:underline">
                See plans
              </Link>
            </span>
          ) : (
            <span>
              You have used your free exam.{" "}
              <Link href="/pricing" className="font-semibold text-brand hover:underline">
                Subscribe or buy lifetime access
              </Link>{" "}
              to take more.
            </span>
          )}
        </p>
        {open && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-warn/40 bg-amber-50 p-4">
            <p className="text-sm">
              You have an unfinished {open.code} session ({STATUS_LABEL[open.status].toLowerCase()}). The clock keeps running
              while you are away.
            </p>
            <Link href={`/exam/${open.id}`} className="btn-primary">
              Return to exam
            </Link>
          </div>
        )}

        <h2 className="mt-10 text-xl font-semibold">Start a practice exam</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {exams.map((e) => (
            <Link key={e.id} href={`/exams/${e.code.toLowerCase()}`} className="card block p-5 hover:shadow-md">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand">
                {LEVEL_LABEL[e.level]} {!e.published && <span className="ml-1 text-warn">(unpublished)</span>}
              </p>
              <p className="mt-1 text-xl font-semibold">{e.code}</p>
              <p className="text-sm">{e.title}</p>
              <p className="mt-3 text-xs text-muted">
                {e.duration_minutes} min · {e.question_count} questions
              </p>
            </Link>
          ))}
        </div>

        <h2 className="mt-12 text-xl font-semibold">Exam history</h2>
        {attempts.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No exams yet. Your score reports will appear here.</p>
        ) : (
          <div className="card mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-wash text-left">
                <tr>
                  <th className="px-4 py-2">Exam</th>
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2">Score</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.id} className="border-t border-line">
                    <td className="px-4 py-2 font-semibold">{a.code}</td>
                    <td className="px-4 py-2">{new Date(a.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</td>
                    <td className="px-4 py-2">{STATUS_LABEL[a.status]}</td>
                    <td className="px-4 py-2">
                      {a.score !== null ? (
                        <span className={a.passed ? "font-semibold text-ok" : "font-semibold text-bad"}>
                          {a.score} {a.passed ? "Pass" : "Fail"}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {a.status === "submitted" || a.status === "expired" || a.status === "revoked" ? (
                        <Link className="text-brand hover:underline" href={`/results/${a.id}`}>
                          Score report
                        </Link>
                      ) : a.status === "checkin" || a.status === "in_progress" ? (
                        <Link className="text-brand hover:underline" href={`/exam/${a.id}`}>
                          Resume
                        </Link>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
