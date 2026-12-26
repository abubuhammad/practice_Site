import { requireAdminPage } from "@/lib/auth";
import Link from "next/link";
import { sql } from "@/lib/db";
import { listExams, STATUS_LABEL } from "@/lib/queries";
import { naira } from "@/lib/access";

export default async function AdminHome() {
  await requireAdminPage(); // before any query (see users/page.tsx)
  const [exams, [stats], recent, [money]] = await Promise.all([
    listExams(true),
    sql<{ users: number; attempts: number; finished: number; passed: number; revoked: number }[]>`
      select (select count(*)::int from users) as users,
             count(*)::int as attempts,
             count(*) filter (where status in ('submitted', 'expired'))::int as finished,
             count(*) filter (where passed)::int as passed,
             count(*) filter (where status = 'revoked')::int as revoked
      from attempts`,
    sql<{ id: number; name: string; email: string; code: string; status: string; score: number | null; passed: boolean | null; strikes: number; created_at: Date }[]>`
      select a.id::int, u.name, u.email, e.code, a.status, a.score, a.passed, a.strikes, a.created_at
      from attempts a join users u on u.id = a.user_id join exams e on e.id = a.exam_id
      order by a.created_at desc limit 30`,
    sql<{ revenue: number; month: number; paying: number }[]>`
      select coalesce(sum(amount_kobo) filter (where status = 'success'), 0)::bigint / 100 as revenue,
             coalesce(sum(amount_kobo) filter (where status = 'success' and paid_at > now() - interval '30 days'), 0)::bigint / 100 as month,
             (select count(*)::int from users where access_lifetime or access_until > now()) as paying
      from payments`,
  ]);

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Candidates", stats.users],
          ["Exam sessions", stats.attempts],
          ["Scored", stats.finished],
          ["Pass rate", stats.finished ? `${Math.round((stats.passed / stats.finished) * 100)}%` : "—"],
          ["Revoked", stats.revoked],
          ["Active plans", money.paying],
          ["Revenue, last 30 days", naira(Number(money.month))],
          ["Revenue, all time", naira(Number(money.revenue))],
        ].map(([label, value]) => (
          <div key={label as string} className="card p-4">
            <p className="text-xs text-muted">{label}</p>
            <p className="text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="text-xl font-semibold">Exams</h2>
        <div className="card mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-wash text-left">
              <tr>
                <th className="px-4 py-2">Code</th>
                <th className="px-4 py-2">Title</th>
                <th className="px-4 py-2">Time</th>
                <th className="px-4 py-2">Form size</th>
                <th className="px-4 py-2">Question bank</th>
                <th className="px-4 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((e) => (
                <tr key={e.id} className="border-t border-line">
                  <td className="px-4 py-2 font-semibold">
                    <Link className="text-brand hover:underline" href={`/admin/exams/${e.code.toLowerCase()}`}>
                      {e.code}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{e.title}</td>
                  <td className="px-4 py-2">{e.duration_minutes} min</td>
                  <td className="px-4 py-2">{e.question_count}</td>
                  <td className={`px-4 py-2 ${e.bank_size < e.question_count ? "text-warn" : ""}`}>{e.bank_size} active</td>
                  <td className="px-4 py-2">{e.published ? <span className="text-ok">Published</span> : <span className="text-muted">Draft</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">To add an exam, import a content file on the Import content page.</p>
      </section>

      <section>
        <h2 className="text-xl font-semibold">Recent exam sessions</h2>
        <div className="card mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-wash text-left">
              <tr>
                <th className="px-4 py-2">Candidate</th>
                <th className="px-4 py-2">Exam</th>
                <th className="px-4 py-2">Started</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Score</th>
                <th className="px-4 py-2">Strikes</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-4 py-2">
                    <Link className="text-brand hover:underline" href={`/admin/attempts/${a.id}`}>
                      {a.name}
                    </Link>
                    <span className="block text-xs text-muted">{a.email}</span>
                  </td>
                  <td className="px-4 py-2">{a.code}</td>
                  <td className="px-4 py-2">{new Date(a.created_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</td>
                  <td className="px-4 py-2">{STATUS_LABEL[a.status]}</td>
                  <td className="px-4 py-2">{a.score ?? "—"}</td>
                  <td className={`px-4 py-2 ${a.strikes ? "font-semibold text-bad" : ""}`}>{a.strikes}</td>
                </tr>
              ))}
              {recent.length === 0 && (
                <tr>
                  <td className="px-4 py-4 text-muted" colSpan={6}>
                    No sessions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
