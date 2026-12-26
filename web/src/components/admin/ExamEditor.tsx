"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { QuestionBody } from "@/components/exam/QuestionBody";
import { pointsFor } from "@/lib/grading";
import { checkQuestion, QuestionInput, toStored, type ExamInput } from "@/lib/question-schema";
import type { PublicQuestion, QuestionType } from "@/lib/types";

type Content = {
  exam: ExamInput;
  caseStudies: { ref: string; title: string; tabs: { title: string; body: string }[]; active: boolean }[];
  questions: Record<string, unknown>[];
};
type Meta = Record<string, { id: number; used: boolean; seen: number; full: number }>;

const TEMPLATES: Record<QuestionType, Record<string, unknown>> = {
  single: { type: "single", stem: "You need to …\n\nWhat should you use?", options: [{ id: "a", text: "" }, { id: "b", text: "" }, { id: "c", text: "" }, { id: "d", text: "" }], correct: "a" },
  multi: { type: "multi", stem: "…\n\nWhich two …? Each correct answer presents a complete solution.", options: [{ id: "a", text: "" }, { id: "b", text: "" }, { id: "c", text: "" }, { id: "d", text: "" }], correct: ["a", "b"] },
  yesno: { type: "yesno", stem: "For each of the following statements, select Yes if the statement is true. Otherwise, select No.", statements: [{ id: "s1", text: "" }, { id: "s2", text: "" }, { id: "s3", text: "" }], values: { s1: true, s2: false, s3: true } },
  order: { type: "order", stem: "You need to …\n\nWhich three actions should you perform in sequence?", items: [{ id: "a", text: "" }, { id: "b", text: "" }, { id: "c", text: "" }, { id: "d", text: "" }], sequence: ["a", "b", "c"] },
  match: { type: "match", stem: "Which … should you use for each requirement?", choices: [{ id: "x", text: "" }, { id: "y", text: "" }], targets: [{ id: "t1", text: "" }, { id: "t2", text: "" }], map: { t1: "x", t2: "y" } },
  dropdown: { type: "dropdown", stem: "Complete the sentence by selecting the correct options.", template: "Use [[s1]] to … and [[s2]] to ….", slots: { s1: { options: ["", ""] }, s2: { options: ["", ""] } }, map: { s1: "", s2: "" } },
  solution: { type: "solution", set: "set1", order: 1, goal: "Your company …\n\nYou need to …", stem: "You …", correct: "yes" },
};

const TYPE_LABEL: Record<string, string> = {
  single: "Multiple choice",
  multi: "Multiple answer",
  yesno: "Yes/No",
  order: "Build list",
  match: "Drag and drop",
  dropdown: "Drop-down (hot area)",
  solution: "Problem-solution",
};

export function ExamEditor({ content, meta }: { content: Content; meta: Meta }) {
  const router = useRouter();
  const exam = content.exam;
  const domainKeys = useMemo(() => new Set(exam.domains.map((d) => d.key)), [exam.domains]);
  const [domain, setDomain] = useState("");
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState(JSON.stringify(exam, null, 2));

  const list = content.questions.filter(
    (q) =>
      (!domain || q.domain === domain) &&
      (!type || q.type === type) &&
      (!search || JSON.stringify(q).toLowerCase().includes(search.toLowerCase())),
  );
  const counts = exam.domains.map((d) => ({
    ...d,
    total: content.questions.filter((q) => q.domain === d.key && q.active !== false && q.type !== "solution" && !q.caseStudy).length,
  }));

  const open = (q: Record<string, unknown> | null, template?: QuestionType) => {
    setMessage(null);
    if (q) {
      setSelected(String(q.ref));
      setDraft(JSON.stringify(q, null, 2));
    } else if (template) {
      setSelected("(new)");
      setDraft(JSON.stringify({ ref: `${template}-${Date.now().toString(36)}`, domain: exam.domains[0]?.key, ...TEMPLATES[template], explanation: "", reference: "" }, null, 2));
    }
  };

  // live validation and preview of the draft
  const preview = useMemo(() => {
    if (!draft) return null;
    let raw: unknown;
    try {
      raw = JSON.parse(draft);
    } catch (e) {
      return { error: `JSON: ${(e as Error).message}` };
    }
    const parsed = QuestionInput.safeParse(raw);
    if (!parsed.success) {
      const i = parsed.error.issues[0];
      return { error: `${i.path.join(".") || "question"}: ${i.message}` };
    }
    const errs = checkQuestion(parsed.data, domainKeys);
    const stored = toStored(parsed.data);
    const q: PublicQuestion = {
      id: 0,
      type: parsed.data.type,
      stem: parsed.data.stem,
      content: stored.content,
      caseStudyId: null,
      points: pointsFor(parsed.data.type, stored.content),
    };
    return { error: errs.join("; "), q, answer: stored.answer as Record<string, unknown> };
  }, [draft, domainKeys]);

  const save = async () => {
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/admin/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ examCode: exam.code, question: JSON.parse(draft) }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMessage({ ok: false, text: d.error || "Could not save." });
    setMessage({ ok: true, text: d.created ? "Question created." : "Question updated." });
    setSelected(JSON.parse(draft).ref);
    router.refresh();
  };

  const action = async (method: "PATCH" | "DELETE", body?: unknown) => {
    const m = selected ? meta[selected] : null;
    if (!m) return;
    if (method === "DELETE" && !confirm("Delete this question permanently?")) return;
    const res = await fetch(`/api/admin/questions/${m.id}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setMessage({ ok: false, text: d.error || "Failed." });
    if (method === "DELETE") {
      setSelected(null);
      setDraft("");
    }
    setMessage({ ok: true, text: method === "DELETE" ? "Deleted." : "Saved." });
    router.refresh();
  };

  const saveSettings = async () => {
    setMessage(null);
    let body: unknown;
    try {
      body = JSON.parse(settings);
    } catch (e) {
      return setMessage({ ok: false, text: `Settings JSON: ${(e as Error).message}` });
    }
    const res = await fetch(`/api/admin/exams/${encodeURIComponent(exam.code)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    setMessage(res.ok ? { ok: true, text: "Exam settings saved." } : { ok: false, text: d.error || "Could not save settings." });
    if (res.ok) router.refresh();
  };

  const current = selected ? meta[selected] : null;
  const currentActive = selected ? content.questions.find((q) => q.ref === selected)?.active !== false : true;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            {exam.code}: {exam.title}
          </h1>
          <p className="text-sm text-muted">
            {exam.durationMinutes} min · {exam.questionCount} questions per form · {exam.solutionSets} problem-solution set(s) ·{" "}
            {exam.caseStudies} case stud(ies) · {exam.published ? "published" : "draft"}
          </p>
        </div>
        <a className="btn-secondary" href={`/api/admin/exams/${encodeURIComponent(exam.code)}`} download={`${exam.code.toLowerCase()}.json`}>
          Export JSON
        </a>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {counts.map((d) => (
          <div key={d.key} className="card p-3 text-sm">
            <p className="font-semibold">{d.name}</p>
            <p className="text-muted">
              {d.min}–{d.max}% · {d.total} active standalone questions
            </p>
          </div>
        ))}
      </div>

      {message && <p className={`rounded-sm px-3 py-2 text-sm ${message.ok ? "bg-green-50 text-ok" : "bg-red-50 text-bad"}`}>{message.text}</p>}

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <aside className="card flex max-h-[80vh] flex-col">
          <div className="space-y-2 border-b border-line p-3">
            <input className="input" placeholder="Search questions" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="flex gap-2">
              <select className="input" value={domain} onChange={(e) => setDomain(e.target.value)}>
                <option value="">All skill areas</option>
                {exam.domains.map((d) => (
                  <option key={d.key} value={d.key}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">All types</option>
                {Object.entries(TYPE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <select className="input" value="" onChange={(e) => e.target.value && open(null, e.target.value as QuestionType)}>
              <option value="">+ New question…</option>
              {Object.entries(TYPE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <ul className="flex-1 divide-y divide-line overflow-y-auto text-sm">
            {list.map((q) => {
              const m = meta[String(q.ref)];
              return (
                <li key={String(q.ref)}>
                  <button className={`block w-full px-3 py-2 text-left hover:bg-wash ${selected === q.ref ? "bg-brand/10" : ""}`} onClick={() => open(q)}>
                    <span className="flex justify-between text-xs text-muted">
                      <span>
                        {String(q.ref)} · {TYPE_LABEL[String(q.type)]}
                      </span>
                      <span>{m?.seen ? `${Math.round((m.full / m.seen) * 100)}% of ${m.seen}` : ""}</span>
                    </span>
                    <span className={`line-clamp-2 ${q.active === false ? "text-muted line-through" : ""}`}>{String(q.stem)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-line px-3 py-2 text-xs text-muted">{list.length} shown · percentage = candidates who got full marks</p>
        </aside>

        <section className="space-y-4">
          {!draft ? (
            <div className="card p-6 text-sm text-muted">Select a question to edit it, or create a new one.</div>
          ) : (
            <>
              <div className="card p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{selected === "(new)" ? "New question" : `Editing ${selected}`}</p>
                  <div className="flex gap-2">
                    {current && (
                      <>
                        <button className="btn-secondary" onClick={() => action("PATCH", { active: !currentActive })}>
                          {currentActive ? "Deactivate" : "Activate"}
                        </button>
                        {!current.used && (
                          <button className="btn-secondary text-bad" onClick={() => action("DELETE")}>
                            Delete
                          </button>
                        )}
                      </>
                    )}
                    <button className="btn-primary" disabled={busy || !preview || !!preview.error} onClick={save}>
                      Save
                    </button>
                  </div>
                </div>
                <textarea className="input h-80 font-mono text-xs" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} />
                {preview?.error && <p className="mt-2 text-sm text-bad">{preview.error}</p>}
              </div>
              {preview?.q && (
                <div className="card p-5">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Preview with the answer key</p>
                  <div className="exam-root" style={{ userSelect: "text" }}>
                    <QuestionBody q={preview.q} value={undefined} onChange={() => {}} disabled answerKey={preview.answer} />
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <details className="card p-4">
        <summary className="cursor-pointer font-semibold">Exam settings</summary>
        <p className="mt-2 text-sm text-muted">
          Times are in minutes. <code>questionCount</code> is the form size; questions are drawn from the bank by skill-area
          weight. <code>maxStrikes</code> is the number of serious breaches that ends an exam. Case studies are edited through
          Export / Import.
        </p>
        <textarea className="input mt-3 h-72 font-mono text-xs" spellCheck={false} value={settings} onChange={(e) => setSettings(e.target.value)} />
        <button className="btn-primary mt-2" onClick={saveSettings}>
          Save settings
        </button>
      </details>
    </div>
  );
}
