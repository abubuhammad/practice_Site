import type { Report } from "@/lib/report";
import { eventLabel } from "@/lib/events";

function fmtDate(d: Date | null) {
  return d ? new Date(d).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" }) : "—";
}

function duration(a: Date | null, b: Date | null) {
  if (!a || !b) return "—";
  const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  return `${m} minute${m === 1 ? "" : "s"}`;
}

export function ScoreReport({ r }: { r: Report }) {
  const revoked = r.status === "revoked";
  const res = r.result;
  const scorePct = r.score !== null ? Math.min(100, r.score / 10) : 0;
  const passPct = r.exam.passingScore / 10;
  return (
    <div className="space-y-6">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line bg-wash px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Score report</p>
            <p className="text-xl font-semibold">
              {r.exam.code}: {r.exam.title}
            </p>
          </div>
          <div className="text-right text-sm">
            <p className="font-semibold">{r.userName}</p>
            <p className="text-muted">{fmtDate(r.submittedAt ?? r.startedAt)}</p>
            <p className="text-muted">Report #{r.id}</p>
          </div>
        </div>

        <div className="px-6 py-6">
          {revoked ? (
            <div className="rounded-sm border border-bad/40 bg-red-50 p-4">
              <p className="text-lg font-semibold text-bad">Exam ended — not scored</p>
              <p className="mt-1 text-sm">{r.revokedReason}</p>
              <p className="mt-1 text-sm">On a real proctored exam, this would end the exam and could lead to a ban from certification exams.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-x-10 gap-y-3">
                <div>
                  <p className="text-sm text-muted">Your score</p>
                  <p className="text-5xl font-light">{r.score}</p>
                </div>
                <div>
                  <p className="text-sm text-muted">Passing score</p>
                  <p className="text-3xl font-light">{r.exam.passingScore}</p>
                </div>
                <div>
                  <p className="text-sm text-muted">Result</p>
                  <p className={`text-3xl font-semibold ${r.passed ? "text-ok" : "text-bad"}`}>{r.passed ? "Pass" : "Fail"}</p>
                </div>
              </div>
              <div className="mt-5">
                <div className="relative h-4 rounded-sm bg-wash">
                  <div className={`h-4 rounded-sm ${r.passed ? "bg-ok" : "bg-bad"}`} style={{ width: `${scorePct}%` }} />
                  <div className="absolute top-[-4px] h-6 w-0.5 bg-ink" style={{ left: `${passPct}%` }} title="Passing score" />
                </div>
                <div className="mt-1 flex justify-between text-xs text-muted">
                  <span>1</span>
                  <span style={{ marginLeft: `${passPct - 8}%` }}>Passing score: {r.exam.passingScore}</span>
                  <span>1000</span>
                </div>
              </div>
              {res?.expired && <p className="mt-4 text-sm text-warn">Time ran out before you ended the exam. Your answers up to that point were scored.</p>}
              <p className="mt-4 text-sm text-muted">
                {r.passed
                  ? "Congratulations. You reached the passing score on this practice exam."
                  : "You did not reach the passing score this time. Use the skill-area breakdown below to focus your study."}{" "}
                Answered {res?.answered ?? 0} of {res?.total ?? 0} questions · time used {duration(r.startedAt, r.submittedAt)} of {r.exam.durationMinutes} minutes.
              </p>
            </>
          )}
        </div>
      </section>

      {!revoked && res && (
        <section className="card px-6 py-5">
          <h2 className="text-lg font-semibold">Performance by skill area</h2>
          <p className="mt-1 text-sm text-muted">
            Each bar shows how you did in that skill area. Areas with fewer questions are less reliable indicators.
          </p>
          <div className="mt-5 space-y-4">
            {r.exam.domains.map((d) => {
              const dr = res.domains.find((x) => x.key === d.key);
              if (!dr) return null;
              return (
                <div key={d.key}>
                  <div className="flex justify-between text-sm">
                    <span>{d.name}</span>
                    <span className="text-muted">{dr.percent}%</span>
                  </div>
                  <div className="mt-1 h-3 rounded-sm bg-wash">
                    <div className={`h-3 rounded-sm ${dr.percent >= 70 ? "bg-brand" : "bg-warn"}`} style={{ width: `${Math.max(2, dr.percent)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card px-6 py-5">
        <h2 className="text-lg font-semibold">Exam integrity</h2>
        <p className="mt-1 text-sm">
          Strikes: <b className={r.strikes ? "text-bad" : "text-ok"}>{r.strikes}</b> of {r.exam.maxStrikes}
          {" · "}
          Warnings: <b>{r.events.filter((e) => e.severity === "warning").length}</b>
        </p>
        {r.events.filter((e) => e.severity !== "info").length === 0 ? (
          <p className="mt-2 text-sm text-ok">No rule breaches were recorded. Well done.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {r.events
              .filter((e) => e.severity !== "info")
              .map((e, i) => (
                <li key={i} className="flex gap-3 py-2">
                  <span className={`w-16 shrink-0 text-xs font-semibold uppercase ${e.severity === "strike" ? "text-bad" : "text-warn"}`}>{e.severity}</span>
                  <span className="flex-1">
                    {eventLabel(e.kind)}
                    {e.detail && <span className="text-muted"> — {e.detail}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-muted">{new Date(e.at).toLocaleTimeString("en-GB")}</span>
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
}
