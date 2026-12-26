import { requireAdminPage } from "@/lib/auth";
import { notFound } from "next/navigation";
import { ScoreReport } from "@/components/ScoreReport";
import { sql } from "@/lib/db";
import { loadReport } from "@/lib/report";

export default async function AdminAttempt({ params }: PageProps<"/admin/attempts/[id]">) {
  await requireAdminPage(); // before any query (see users/page.tsx)
  const { id } = await params;
  const attemptId = Number(id);
  if (!Number.isInteger(attemptId)) notFound();
  const r = await loadReport(attemptId, null);
  if (!r) notFound();
  const [extra] = await sql<{ survey: Record<string, unknown> | null; item_comments: Record<string, string>; checkin: Record<string, unknown> }[]>`
    select survey, item_comments, checkin from attempts where id = ${attemptId}`;
  const commentQs = Object.keys(extra.item_comments ?? {}).length
    ? await sql<{ id: number; ref: string; stem: string }[]>`select id::int, ref, stem from questions where id = any(${Object.keys(extra.item_comments).map(Number)})`
    : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <p className="text-sm text-muted">
        {r.userName} · {r.userEmail}
      </p>
      <ScoreReport r={r} />
      <section className="card px-6 py-5 text-sm">
        <h2 className="text-lg font-semibold">Full event log</h2>
        <ul className="mt-3 divide-y divide-line">
          {r.events.map((e, i) => (
            <li key={i} className="flex gap-3 py-1.5">
              <span className="w-40 shrink-0 text-xs text-muted">{new Date(e.at).toLocaleString("en-GB")}</span>
              <span className="w-16 shrink-0 text-xs uppercase">{e.severity}</span>
              <span>
                {e.kind}
                {e.detail && <span className="text-muted"> — {e.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
      {commentQs.length > 0 && (
        <section className="card px-6 py-5 text-sm">
          <h2 className="text-lg font-semibold">Question comments</h2>
          {commentQs.map((q) => (
            <div key={q.id} className="mt-3 border-t border-line pt-3">
              <p className="text-xs text-muted">
                {q.ref}: {q.stem.slice(0, 120)}
              </p>
              <p className="mt-1">{extra.item_comments[String(q.id)]}</p>
            </div>
          ))}
        </section>
      )}
      {extra.survey && (
        <section className="card px-6 py-5 text-sm">
          <h2 className="text-lg font-semibold">Survey</h2>
          <dl className="mt-2 space-y-1">
            {Object.entries(extra.survey).map(([k, v]) => (
              <div key={k} className="flex gap-3">
                <dt className="w-28 text-muted">{k}</dt>
                <dd>{String(v)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
