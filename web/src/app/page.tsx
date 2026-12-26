import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { LEVEL_LABEL, listExams } from "@/lib/queries";

export default async function Home() {
  const exams = await listExams();
  return (
    <>
      <SiteHeader />
      <main>
        <section className="border-b border-line bg-wash">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-2 md:items-center">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-brand">Azure certification practice</p>
              <h1 className="mt-2 text-4xl font-semibold leading-tight">Sit the exam before you sit the exam.</h1>
              <p className="mt-4 text-lg text-muted">
                A full rehearsal of a proctored certification exam: check-in, rules, the candidate agreement, the timed
                exam with locked sections, breaks, review screens, and a scaled score report. Nothing about the real day
                will surprise you.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/register" className="btn-primary px-6 py-3 text-base">
                  Create a free account
                </Link>
                <Link href="#exams" className="btn-secondary px-6 py-3 text-base">
                  See the exams
                </Link>
              </div>
            </div>
            <div className="card overflow-hidden shadow-sm">
              <div className="flex items-start justify-between border-b border-line px-5 py-4">
                <div>
                  <p className="text-2xl font-light">Question 7 (of 45)</p>
                  <p className="mt-1 text-xs text-muted">☐ Review later&nbsp;&nbsp; ☐ Comment later</p>
                </div>
                <p className="text-lg font-light">
                  Time remaining <span className="text-ok">00:31:12</span>
                </p>
              </div>
              <div className="space-y-3 px-5 py-5 text-sm">
                <p>Your company plans to move a line-of-business app to Azure.</p>
                <p>You need to recommend a service that runs the app without managing the operating system.</p>
                <p>What should you recommend?</p>
                {["A. Azure Virtual Machines", "B. Azure App Service", "C. Azure Virtual Desktop", "D. Azure Dedicated Host"].map(
                  (o, i) => (
                    <div key={o} className={`flex items-center gap-2 rounded-sm border px-3 py-2 ${i === 1 ? "border-brand" : "border-line"}`}>
                      <span className={`h-3 w-3 rounded-full border ${i === 1 ? "border-4 border-brand" : "border-muted"}`} />
                      {o}
                    </div>
                  ),
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-semibold">What you rehearse</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {[
              ["Check-in and rules", "A system test, a workspace checklist, the exam rules and a candidate agreement you must accept before the clock starts."],
              ["The real exam screen", "Question counter, Review later and Comment later, a running clock, calculator, colour schemes, review screens and section locks."],
              ["Every question format", "Multiple choice, multiple answer, Yes/No series, drag and drop, build list, drop-down sentences, problem-solution sets and case studies."],
              ["Exam timing", "The official exam and seat times. The clock keeps running during breaks, and earlier questions lock afterwards."],
              ["Scaled scoring", "Scored 1 to 1,000 with a pass mark of 700, part credit on multi-part questions and no penalty for guessing."],
              ["Integrity monitoring", "Leaving full screen, switching windows, second screens and copy attempts are detected, logged and can end the exam."],
            ].map(([t, d]) => (
              <div key={t} className="card p-5">
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-2 text-sm text-muted">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="exams" className="border-t border-line bg-wash">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <h2 className="text-2xl font-semibold">Available exams</h2>
            {exams.length === 0 ? (
              <p className="mt-4 text-muted">Exams are being prepared. Check back soon.</p>
            ) : (
              <div className="mt-6 grid gap-5 md:grid-cols-3">
                {exams.map((e) => (
                  <Link key={e.id} href={`/exams/${e.code.toLowerCase()}`} className="card block p-5 transition-shadow hover:shadow-md">
                    <p className="text-xs font-semibold uppercase tracking-wide text-brand">{LEVEL_LABEL[e.level]}</p>
                    <p className="mt-1 text-xl font-semibold">{e.code}</p>
                    <p className="text-sm">{e.title}</p>
                    <p className="mt-3 text-xs text-muted">
                      {e.duration_minutes} min exam · {e.question_count} questions · pass at {e.passing_score}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
