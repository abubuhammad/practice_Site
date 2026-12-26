"use client";

import { useEffect, useState } from "react";
import { QuestionBody } from "./exam/QuestionBody";
import type { PublicQuestion, Response } from "@/lib/types";

type Item = {
  index: number;
  question: PublicQuestion;
  response: Response | null;
  answer: Record<string, unknown> | null;
  explanation: string;
  referenceUrl: string;
  earned: number;
  possible: number;
  flagged: boolean;
};

export function AnswerReview({ attemptId, domains }: { attemptId: number; domains: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<(Item & { domainKey: string })[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "wrong" | "flagged">("wrong");

  useEffect(() => {
    if (!open || items) return;
    fetch(`/api/attempts/${attemptId}/review`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setItems(d.items);
      })
      .catch((e) => setError(e.message));
  }, [open, items, attemptId]);

  if (!open)
    return (
      <section className="card px-6 py-5">
        <h2 className="text-lg font-semibold">Practice review</h2>
        <p className="mt-1 text-sm text-muted">
          The real exam never shows which questions you missed. This simulator does, so you can learn from it: see the correct
          answers, why they are correct, and where to read more.
        </p>
        <button className="btn-primary mt-4" onClick={() => setOpen(true)}>
          Review my answers
        </button>
      </section>
    );

  const shown = (items ?? []).filter((i) => (filter === "wrong" ? i.earned < i.possible : filter === "flagged" ? i.flagged : true));
  return (
    <section className="card px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Practice review</h2>
        <div className="flex gap-1 text-sm">
          {(["wrong", "flagged", "all"] as const).map((f) => (
            <button key={f} className={`rounded-sm border px-3 py-1 ${filter === f ? "border-brand bg-brand text-white" : "border-line"}`} onClick={() => setFilter(f)}>
              {f === "wrong" ? "Not fully correct" : f === "flagged" ? "Marked for review" : "All questions"}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-bad">{error}</p>}
      {!items && !error && <p className="mt-3 text-sm text-muted">Loading…</p>}
      {items && shown.length === 0 && <p className="mt-4 text-sm text-muted">Nothing to show for this filter.</p>}
      <div className="exam-root mt-4 space-y-6" style={{ userSelect: "text" }}>
        {shown.map((it) => (
          <article key={it.index} className="rounded-sm border border-line p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="font-semibold">
                Question {it.index + 1} <span className="font-normal text-muted">· {domains[it.domainKey] ?? it.domainKey}</span>
              </span>
              <span className={`font-semibold ${it.earned === it.possible ? "text-ok" : it.earned > 0 ? "text-warn" : "text-bad"}`}>
                {it.earned} / {it.possible} point{it.possible === 1 ? "" : "s"}
              </span>
            </div>
            <QuestionBody q={it.question} value={it.response ?? undefined} onChange={() => {}} disabled answerKey={it.answer} />
            {(it.explanation || it.referenceUrl) && (
              <div className="mt-4 rounded-sm bg-wash p-4 text-sm">
                {it.explanation && (
                  <>
                    <p className="font-semibold">Explanation</p>
                    <p className="mt-1 whitespace-pre-wrap">{it.explanation}</p>
                  </>
                )}
                {it.referenceUrl && (
                  <a className="mt-2 inline-block text-brand hover:underline" href={it.referenceUrl} target="_blank" rel="noreferrer">
                    Read more on Microsoft Learn ↗
                  </a>
                )}
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
