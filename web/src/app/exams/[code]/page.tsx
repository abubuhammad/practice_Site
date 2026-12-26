import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { StartExamButton } from "@/components/StartExamButton";
import { currentUser } from "@/lib/auth";
import { examByCode, LEVEL_LABEL } from "@/lib/queries";
import { getAccess } from "@/lib/billing";
import { sql } from "@/lib/db";

export default async function ExamPage({ params }: PageProps<"/exams/[code]">) {
  const { code } = await params;
  const [exam, user] = await Promise.all([examByCode(code), currentUser()]);
  if (!exam || (!exam.published && user?.role !== "admin")) notFound();
  const access = user ? await getAccess(sql, user.id) : null;
  const [open] = user
    ? await sql<{ id: number }[]>`
        select id::int from attempts where user_id = ${user.id} and status in ('checkin', 'in_progress') limit 1`
    : [];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-brand">{LEVEL_LABEL[exam.level]} practice exam</p>
        <h1 className="mt-1 text-3xl font-semibold">
          {exam.code}: {exam.title}
        </h1>
        {exam.description && <p className="mt-3 max-w-3xl text-muted">{exam.description}</p>}

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          <div className="space-y-6 md:col-span-2">
            <section className="card p-5">
              <h2 className="text-lg font-semibold">Skills measured</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {exam.domains.map((d) => (
                  <li key={d.key} className="flex justify-between gap-4 border-b border-line pb-2 last:border-0">
                    <span>{d.name}</span>
                    <span className="shrink-0 text-muted">
                      {d.min}–{d.max}%
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="card p-5 text-sm">
              <h2 className="text-lg font-semibold">How this exam runs</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5">
                <li>
                  Check-in first: a system test, a workspace checklist, the exam rules and the candidate agreement. You have{" "}
                  {exam.seat_minutes - exam.duration_minutes} minutes for this before the session closes.
                </li>
                <li>
                  The exam clock then runs for {exam.duration_minutes} minutes. It keeps running during breaks and if you
                  leave.
                </li>
                <li>
                  About {exam.question_count} questions. Some are worth more than one point, and wrong answers are not
                  penalised.
                </li>
                {exam.solution_sets > 0 && (
                  <li>Problem-solution sets: once you answer one of these questions, you cannot go back to it.</li>
                )}
                {exam.case_studies > 0 && (
                  <li>Case studies: you can move freely inside a case study, but once you leave it you cannot return.</li>
                )}
                <li>A break locks every question you have already seen.</li>
                <li>Scored from 1 to 1,000. You need {exam.passing_score} to pass.</li>
                <li>
                  The exam runs in full screen and is monitored. Each serious breach (such as leaving the exam window) is a
                  strike. At {exam.max_strikes} strikes the exam is ended with no score.
                </li>
              </ul>
            </section>
          </div>
          <aside className="card h-fit space-y-4 p-5">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Exam time</dt>
                <dd className="font-semibold">{exam.duration_minutes} minutes</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Seat time</dt>
                <dd className="font-semibold">{exam.seat_minutes} minutes</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Questions</dt>
                <dd className="font-semibold">{exam.question_count}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Passing score</dt>
                <dd className="font-semibold">{exam.passing_score} / 1000</dd>
              </div>
            </dl>
            <p className="text-xs text-muted">
              Use a laptop or desktop with a single screen, a current Chrome, Edge or Firefox, and a stable connection. Phones
              and tablets are not supported.
            </p>
            {user && (open || access?.canStart) ? (
              <>
                {!open && access?.kind === "free" && (
                  <p className="rounded-md bg-wash p-2 text-xs">This will use your free exam.</p>
                )}
                <StartExamButton code={exam.code} />
              </>
            ) : user ? (
              <div className="space-y-3">
                <p className="text-sm">You have used your free exam. Subscribe or buy lifetime access to take this exam.</p>
                <Link href="/pricing" className="btn-primary w-full py-2.5">
                  See plans
                </Link>
              </div>
            ) : (
              <Link href={`/login?next=/exams/${exam.code.toLowerCase()}`} className="btn-primary w-full py-2.5">
                Sign in to start
              </Link>
            )}
          </aside>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
