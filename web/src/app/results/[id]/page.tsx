import Link from "next/link";
import { notFound } from "next/navigation";
import { AnswerReview } from "@/components/AnswerReview";
import { ScoreReport } from "@/components/ScoreReport";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { requireUser } from "@/lib/auth";
import { loadReport } from "@/lib/report";

export const metadata = { title: "Score report" };

export default async function ResultsPage({ params }: PageProps<"/results/[id]">) {
  const { id } = await params;
  const attemptId = Number(id);
  if (!Number.isInteger(attemptId)) notFound();
  const user = await requireUser(`/results/${attemptId}`);
  const r = await loadReport(attemptId, user.id);
  if (!r) notFound();
  const finished = r.status === "submitted" || r.status === "expired" || r.status === "revoked";

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-10">
        {!finished ? (
          <div className="card p-6">
            <p>This exam has not finished yet.</p>
            <Link className="btn-primary mt-4" href={`/exam/${r.id}`}>
              Return to exam
            </Link>
          </div>
        ) : (
          <>
            <ScoreReport r={r} />
            {r.status !== "revoked" && <AnswerReview attemptId={r.id} domains={Object.fromEntries(r.exam.domains.map((d) => [d.key, d.name]))} />}
            <div className="flex gap-3">
              <Link className="btn-primary" href={`/exams/${r.exam.code.toLowerCase()}`}>
                Take {r.exam.code} again
              </Link>
              <Link className="btn-secondary" href="/dashboard">
                My exams
              </Link>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
