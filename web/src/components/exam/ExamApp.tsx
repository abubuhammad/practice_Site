"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AttemptState } from "@/lib/attempt-route";
import { eventLabel } from "@/lib/events";
import { isAnswered } from "@/lib/grading";
import type { FormSection, PublicQuestion, Response } from "@/lib/types";
import { Agreement, CheckinShell, Rules, SystemCheck, Tutorial, Workspace } from "./Checkin";
import { Paragraphs, QuestionBody } from "./QuestionBody";
import { Calculator, Modal, SCHEMES, Watermark, Whiteboard } from "./Tools";
import { enterFullscreen, exitFullscreen, useProctor, type ProctorEvent } from "./useProctor";

class ApiError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

const STRIKE_KINDS = new Set(["tab_hidden", "fullscreen_exit", "multi_screen", "second_session"]);

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function ExamApp({ attemptId }: { attemptId: number }) {
  const [state, setState] = useState<AttemptState | null>(null);
  const [loadError, setLoadError] = useState("");
  const [moved, setMoved] = useState(false);
  const tokenRef = useRef<string | null>(null);
  const storageKey = `exam-session-${attemptId}`;

  const load = useCallback(async () => {
    const res = await fetch(`/api/attempts/${attemptId}`, { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setLoadError(data.error || "Could not load the exam.");
      return null;
    }
    setState(data);
    return data as AttemptState;
  }, [attemptId]);

  const claim = useCallback(async () => {
    const res = await fetch(`/api/attempts/${attemptId}/claim`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      await load();
      return;
    }
    tokenRef.current = data.token;
    sessionStorage.setItem(storageKey, data.token);
    setMoved(false);
    setState(data.state);
  }, [attemptId, load, storageKey]);

  // One start-up per mount, shared if the effect runs twice (React dev mode),
  // so two claims cannot race and leave this tab holding a stale token.
  const bootRef = useRef<Promise<void> | null>(null);
  useEffect(() => {
    bootRef.current ??= (async () => {
      const s = await load();
      if (!s) return;
      if (s.attempt.status === "checkin" || s.attempt.status === "in_progress") {
        const stored = sessionStorage.getItem(storageKey);
        if (stored) tokenRef.current = stored;
        else await claim();
      }
    })();
  }, [load, claim, storageKey]);

  const call = useCallback(
    async <T = Record<string, unknown>,>(path: string, body: unknown = {}): Promise<T> => {
      const res = await fetch(`/api/attempts/${attemptId}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-exam-session": tokenRef.current ?? "" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.code === "session_moved") {
        setMoved(true);
        throw new ApiError(data.error, data.code);
      }
      if (res.status === 409 && String(data.code ?? "").startsWith("status_")) {
        await load();
        throw new ApiError(data.error, data.code);
      }
      if (!res.ok) throw new ApiError(data.error || "Something went wrong.", data.code);
      return data as T;
    },
    [attemptId, load],
  );

  if (loadError) return <Centered title="Exam unavailable" text={loadError} link />;
  if (!state) return <Centered title="Loading your exam…" />;
  if (moved) return <Moved onTakeOver={claim} />;

  const s = state.attempt.status;
  if (s === "abandoned") return <Centered title="This exam session has ended" text="The check-in was not completed or the candidate agreement was declined. You can start a new session from your dashboard." link />;
  if (s === "revoked")
    return (
      <Centered
        title="Your exam has been ended"
        text={`${state.attempt.revokedReason ?? "The exam rules were broken."} The exam was not scored. Your score report lists everything that was recorded.`}
        href={`/results/${attemptId}`}
        hrefLabel="View the report"
        onMount={exitFullscreen}
      />
    );
  if (s === "submitted" || s === "expired") return <PostExam state={state} call={call} />;
  if (s === "checkin") return <CheckinFlow state={state} setState={setState} call={call} />;
  return <ExamRunner key={state.attempt.startedAt} state={state} call={call} reload={load} />;
}

// ---------------------------------------------------------------- small screens

function Centered({ title, text, link, href, hrefLabel, onMount }: { title: string; text?: string; link?: boolean; href?: string; hrefLabel?: string; onMount?: () => void }) {
  useEffect(() => {
    onMount?.();
  }, [onMount]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-wash p-6">
      <div className="card max-w-lg p-8 text-center">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {text && <p className="mt-3 text-sm text-muted">{text}</p>}
        <div className="mt-6 flex justify-center gap-3">
          {href && (
            <a className="btn-primary" href={href}>
              {hrefLabel}
            </a>
          )}
          {(link || href) && (
            <a className="btn-secondary" href="/dashboard">
              Go to my exams
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function Moved({ onTakeOver }: { onTakeOver: () => void }) {
  useEffect(() => {
    exitFullscreen();
  }, []);
  return (
    <div className="flex min-h-screen items-center justify-center bg-wash p-6">
      <div className="card max-w-lg p-8 text-center">
        <h1 className="text-2xl font-semibold">This exam is open somewhere else</h1>
        <p className="mt-3 text-sm text-muted">
          Your exam was opened in another window or on another device, so this window was disconnected. Only one window can
          run the exam. Opening it in more than one place is recorded as a strike.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button className="btn-primary" onClick={onTakeOver}>
            Continue the exam here
          </button>
          <a className="btn-secondary" href="/dashboard">
            Close
          </a>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- check-in

type Call = <T = Record<string, unknown>>(path: string, body?: unknown) => Promise<T>;

function CheckinFlow({ state, setState, call }: { state: AttemptState; setState: (s: AttemptState) => void; call: Call }) {
  const router = useRouter();
  const { exam, attempt } = state;
  const done = attempt.checkin as Record<string, unknown>;
  const step = ["system", "workspace", "rules", "agreement"].findIndex((k) => !done[k]);
  const current = step === -1 ? 4 : step;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offset] = useState(() => state.serverNow - Date.now());
  const limit = Math.max((exam.seatMinutes - exam.durationMinutes) * 60_000, 10 * 60_000);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const remaining = attempt.createdAt + limit - (now + offset);

  useEffect(() => {
    if (remaining <= 0) window.location.reload();
  }, [remaining]);

  // keep the session alive during check-in
  useEffect(() => {
    const t = setInterval(() => call("heartbeat", { events: [] }).catch(() => {}), 20_000);
    return () => clearInterval(t);
  }, [call]);

  const submit = async (stepName: string, data: Record<string, unknown> = {}, accept = true) => {
    setError("");
    try {
      setState(await call<AttemptState>("checkin", { step: stepName, data, accept }));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <CheckinShell exam={exam} step={current} remaining={fmt(remaining)}>
      {error && <p className="mb-4 rounded-sm bg-red-50 px-3 py-2 text-sm text-bad">{error}</p>}
      {current === 0 && <SystemCheck serverNow={state.serverNow} onDone={(d) => submit("system", d)} />}
      {current === 1 && <Workspace onDone={(d) => submit("workspace", d)} />}
      {current === 2 && <Rules exam={exam} onDone={(d) => submit("rules", d)} />}
      {current === 3 && <Agreement name={state.user.name} onAccept={() => submit("agreement")} onDecline={() => submit("agreement", {}, false)} />}
      {current === 4 && (
        <Tutorial
          exam={exam}
          busy={busy}
          error={error}
          onStart={async () => {
            setBusy(true);
            setError("");
            const ok = await enterFullscreen();
            if (!ok) {
              setError("The exam must run in full screen. Allow full screen in your browser and try again.");
              setBusy(false);
              return;
            }
            try {
              setState(await call<AttemptState>("start"));
            } catch (e) {
              if ((e as ApiError).code === "payment_required") {
                await exitFullscreen();
                router.push("/pricing?reason=free_used");
                return;
              }
              setError((e as Error).message);
              setBusy(false);
            }
          }}
        />
      )}
    </CheckinShell>
  );
}

// ---------------------------------------------------------------- the exam

type View = "question" | "review" | "intro" | "break" | "done";
type Filter = "all" | "incomplete" | "marked" | null;

function ExamRunner({ state, call, reload }: { state: AttemptState; call: Call; reload: () => Promise<AttemptState | null> }) {
  const form = state.form!;
  const questions = state.questions;
  const total = form.items.length;
  const a = state.attempt;

  const [lockedBefore, setLockedBefore] = useState(a.lockedBefore);
  const [idx, setIdx] = useState(Math.min(Math.max(a.currentIndex, a.lockedBefore), Math.max(total - 1, 0)));
  const [responses, setResponses] = useState<Record<string, Response>>(a.responses);
  const [flags, setFlags] = useState<number[]>(a.flags);
  const [commentFlags, setCommentFlags] = useState<number[]>(a.commentFlags);
  const [deadline, setDeadline] = useState(a.deadline!);
  const [offset, setOffset] = useState(() => state.serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [strikes, setStrikes] = useState(a.strikes);
  const [warning, setWarning] = useState<{ label: string; strikes: number } | null>(null);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<Filter>(null);
  const [showCase, setShowCase] = useState(false);
  const [caseTab, setCaseTab] = useState(0);
  const [scheme, setScheme] = useState("default");
  const [tool, setTool] = useState<"calc" | "board" | "help" | "scheme" | null>(null);
  const [dialog, setDialog] = useState<"endSection" | "finish" | "break" | "reset" | null>(null);
  const [busy, setBusy] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const seenIntros = useRef<Set<number>>(new Set());
  const section = (i: number) => form.sections.find((s) => i >= s.start && i < s.end);
  const currentSection = section(lockedBefore);
  const sec = section(idx) ?? currentSection;
  const initialView = (): View => {
    if (lockedBefore >= total) return "done";
    const cs = section(lockedBefore);
    if (cs && cs.kind !== "standard" && idx === cs.start && !sessionStorage.getItem(`intro-${a.id}-${cs.start}`)) return "intro";
    return "question";
  };
  const [view, setView] = useState<View>(initialView);

  // ---- clock
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const remaining = deadline - (now + offset);

  // ---- saving: answers are saved shortly after each change and before moving on
  const pending = useRef<Map<number, Response | null>>(new Map());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useCallback(async () => {
    clearTimeout(saveTimer.current);
    const items = [...pending.current.entries()];
    pending.current.clear();
    for (const [index, response] of items) {
      try {
        await call("save", { index, response });
      } catch (e) {
        if ((e as ApiError).code !== "locked") setNotice((e as Error).message);
      }
    }
  }, [call]);
  const queueSave = (index: number, response: Response | null) => {
    pending.current.set(index, response);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, 700);
  };

  // ---- monitoring
  const queue = useRef<ProctorEvent[]>([]);
  const lastStrikeLabel = useRef("");
  const idxRef = useRef(idx);
  useEffect(() => {
    idxRef.current = idx;
  }, [idx]);
  const beat = useCallback(async () => {
    const events = queue.current.splice(0);
    try {
      const r = await call<{ status: string; serverNow: number; deadline: number; strikes: number; maxStrikes: number }>("heartbeat", {
        index: idxRef.current,
        events,
      });
      setOffset(r.serverNow - Date.now());
      if (r.deadline) setDeadline(r.deadline);
      setStrikes((prev) => {
        if (r.strikes > prev) setWarning({ label: lastStrikeLabel.current || "A rule breach was recorded", strikes: r.strikes });
        return r.strikes;
      });
      if (r.status !== "in_progress") await reload();
    } catch (e) {
      if (!(e instanceof ApiError)) queue.current.unshift(...events); // offline: keep for the next beat
    }
  }, [call, reload]);

  const onBreak = view === "break";
  const proctorActive = !onBreak && !finishing;
  const report = useCallback(
    (e: ProctorEvent) => {
      queue.current.push(e);
      if (STRIKE_KINDS.has(e.kind)) {
        lastStrikeLabel.current = eventLabel(e.kind);
        beat();
      } else if (["copy", "paste", "cut", "print_screen", "devtools", "blocked_shortcut", "context_menu"].includes(e.kind)) {
        setNotice(`${eventLabel(e.kind)}. This is not allowed and has been recorded.`);
      }
    },
    [beat],
  );
  const { fullscreen, idle, clearIdle } = useProctor(proctorActive, report);

  useEffect(() => {
    const t = setInterval(beat, 10_000);
    return () => clearInterval(t);
  }, [beat]);

  // ---- time up
  const timeUpHandled = useRef(false);
  useEffect(() => {
    if (remaining > 0 || timeUpHandled.current) return;
    timeUpHandled.current = true;
    setFinishing(true);
    flush().finally(() => setTimeout(() => beat().then(() => reload()), 6000));
  }, [remaining, flush, beat, reload]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  // ---- navigation
  const q: PublicQuestion | undefined = questions[idx];
  const qid = q ? String(q.id) : "";
  const answered = (i: number) => {
    const qq = questions[i];
    return !!qq && isAnswered(qq.type, qq.content, responses[String(qq.id)]);
  };
  const matches = (i: number, f: Filter) => f === "all" || (f === "incomplete" && !answered(i)) || (f === "marked" && flags.includes(i));

  const enter = (to: number) => {
    if (to >= total) {
      setView("done");
      return;
    }
    const ns = section(to);
    setIdx(to);
    setFilter(null);
    setShowCase(false);
    if (ns && ns.kind !== "standard" && to === ns.start && !seenIntros.current.has(ns.start) && !sessionStorage.getItem(`intro-${a.id}-${ns.start}`)) {
      setView("intro");
    } else setView("question");
  };

  const goNext = async () => {
    if (!sec || !q) return;
    if (sec.kind === "solution") {
      setBusy(true);
      clearTimeout(saveTimer.current);
      pending.current.delete(idx);
      try {
        const r = await call<{ lockedBefore: number }>("save", { index: idx, response: responses[qid] ?? null, commit: true });
        setLockedBefore(r.lockedBefore);
        enter(r.lockedBefore);
      } catch (e) {
        setNotice((e as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }
    await flush();
    if (filter) {
      for (let i = idx + 1; i < sec.end; i++) if (matches(i, filter)) return setIdx(i);
      setView("review");
      return;
    }
    if (idx + 1 < sec.end) setIdx(idx + 1);
    else setView("review");
  };

  const goPrev = async () => {
    if (!sec || sec.kind === "solution") return;
    await flush();
    if (filter) {
      for (let i = idx - 1; i >= lockedBefore; i--) if (matches(i, filter)) return setIdx(i);
      return;
    }
    if (idx > Math.max(lockedBefore, sec.start)) setIdx(idx - 1);
  };

  const setAnswer = (v: Response | null) => {
    if (!q) return;
    setResponses((r) => {
      const next = { ...r };
      if (v === null) delete next[qid];
      else next[qid] = v;
      return next;
    });
    queueSave(idx, v);
  };

  const toggleFlag = async (kind: "review" | "comment", on: boolean) => {
    const setter = kind === "review" ? setFlags : setCommentFlags;
    setter((list) => (on ? [...new Set([...list, idx])].sort((x, y) => x - y) : list.filter((i) => i !== idx)));
    try {
      await call("save", { index: idx, [kind]: on });
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const endSection = async () => {
    setDialog(null);
    setBusy(true);
    await flush();
    const isLast = currentSection && currentSection.end >= total;
    try {
      if (isLast) {
        await finish();
        return;
      }
      const r = await call<{ lockedBefore: number }>("section");
      setLockedBefore(r.lockedBefore);
      enter(r.lockedBefore);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setDialog(null);
    setFinishing(true);
    await flush();
    try {
      await call("finish");
    } catch {
      /* status change reloads below */
    }
    await exitFullscreen();
    await reload();
  };

  const startBreak = async () => {
    setDialog(null);
    await flush();
    try {
      const r = await call<{ lockedBefore: number }>("break", { action: "start" });
      setLockedBefore(r.lockedBefore);
      setIdx(Math.min(r.lockedBefore, total - 1));
      setView("break");
      await exitFullscreen();
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const endBreak = async () => {
    const ok = await enterFullscreen();
    if (!ok) {
      setNotice("Allow full screen to return to the exam.");
      return;
    }
    try {
      await call("break", { action: "end" });
    } catch {
      /* clock and status come back with the next heartbeat */
    }
    enter(lockedBefore);
  };

  // ---- derived
  const caseStudy = sec?.kind === "case" ? state.caseStudies.find((c) => c.id === sec.caseStudyId) : undefined;
  const sectionItems = currentSection ? Array.from({ length: currentSection.end - currentSection.start }, (_, k) => currentSection.start + k) : [];
  const isLastSection = !!currentSection && currentSection.end >= total;
  const seenCount = Math.max(idx, a.maxSeen) + 1;
  const watermark = `${state.user.name} · ${state.user.email} · #${a.id}`;

  // ---------------------------------------------------------------- render
  return (
    <div className="exam-root fixed inset-0 flex flex-col" data-scheme={scheme}>
      <Watermark text={watermark} />

      {/* top bar */}
      <header className="flex items-start justify-between px-6 pt-4 pb-2">
        <div className="flex items-start gap-3">
          {view === "question" && sec?.kind !== "solution" ? (
            <button className="exam-circle mt-1" title="Review screen" aria-label="Go to the review screen" onClick={async () => { await flush(); setView("review"); }}>
              <span className="text-lg leading-none">↶</span>
            </button>
          ) : (
            <span className="exam-circle mt-1 opacity-30" aria-hidden>
              <span className="text-lg leading-none">↶</span>
            </span>
          )}
          <div>
            <p className="text-[28px] leading-tight font-light">
              {view === "question" ? `Question ${idx + 1} (of ${total})` : view === "review" ? "Review" : view === "break" ? "Break" : view === "intro" ? (currentSection?.kind === "case" ? "Case study" : "Problem-solution set") : "End of exam"}
            </p>
            {view === "question" && (
              <div className="mt-1 space-y-0.5 text-sm">
                <label className={`flex items-center gap-2 ${sec?.kind === "solution" ? "opacity-40" : ""}`}>
                  <input type="checkbox" disabled={sec?.kind === "solution"} checked={flags.includes(idx)} onChange={(e) => toggleFlag("review", e.target.checked)} />
                  Review later
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={commentFlags.includes(idx)} onChange={(e) => toggleFlag("comment", e.target.checked)} />
                  Comment later
                </label>
              </div>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-[24px] font-light">
            Time remaining{" "}
            <span className="font-normal" style={{ color: remaining < 5 * 60_000 ? "#d13438" : "var(--exam-time)" }}>
              {fmt(remaining)}
            </span>
          </p>
          {caseStudy && view === "question" && (
            <button className="mt-2 rounded-[2px] border px-3 py-1 text-sm" style={{ borderColor: "var(--exam-fg)" }} onClick={() => setShowCase(!showCase)}>
              {showCase ? "Question" : "Case study"}
            </button>
          )}
          {strikes > 0 && (
            <p className="mt-1 text-xs" style={{ color: "#d13438" }}>
              Strikes: {strikes} of {state.exam.maxStrikes}
            </p>
          )}
        </div>
      </header>

      {/* body */}
      <main className="relative flex-1 overflow-y-auto px-6 pb-6 md:px-16">
        {view === "question" && q && !showCase && (
          <div className="max-w-5xl pt-4">
            <QuestionBody q={q} value={responses[qid]} onChange={setAnswer} disabled={finishing} />
          </div>
        )}
        {view === "question" && caseStudy && showCase && (
          <div className="flex max-w-6xl gap-6 pt-4">
            <nav className="w-56 shrink-0 space-y-1 text-sm">
              <p className="mb-2 font-semibold">{caseStudy.title}</p>
              {caseStudy.tabs.map((t, i) => (
                <button key={t.title} className="exam-option block w-full rounded-[2px] px-3 py-2 text-left" data-selected={caseTab === i} onClick={() => setCaseTab(i)}>
                  {t.title}
                </button>
              ))}
            </nav>
            <div className="flex-1 text-[15px] leading-relaxed">
              <h2 className="mb-3 text-xl font-light">{caseStudy.tabs[caseTab]?.title}</h2>
              <Paragraphs text={caseStudy.tabs[caseTab]?.body ?? ""} />
            </div>
          </div>
        )}
        {view === "review" && currentSection && (
          <ReviewScreen
            section={currentSection}
            items={sectionItems}
            questions={questions}
            answered={answered}
            flags={flags}
            isLast={isLastSection}
            onOpen={(i, f) => {
              setFilter(f);
              setIdx(i);
              setView("question");
            }}
            onFilter={(f) => {
              const first = sectionItems.find((i) => matches(i, f));
              if (first === undefined) {
                setNotice(f === "marked" ? "No questions are marked for review." : "There are no incomplete questions.");
                return;
              }
              setFilter(f);
              setIdx(first);
              setView("question");
            }}
            onEnd={() => setDialog(isLastSection ? "finish" : "endSection")}
          />
        )}
        {view === "intro" && currentSection && (
          <SectionIntro
            section={currentSection}
            onContinue={() => {
              seenIntros.current.add(currentSection.start);
              sessionStorage.setItem(`intro-${a.id}-${currentSection.start}`, "1");
              setView("question");
            }}
          />
        )}
        {view === "break" && (
          <div className="mx-auto max-w-xl pt-16 text-center">
            <p className="text-lg">You are on a break.</p>
            <p className="exam-muted mt-2 text-sm">
              The exam clock is still running. You may leave your desk. When you return, you will continue from question{" "}
              {Math.min(lockedBefore + 1, total)}; questions before it are locked.
            </p>
            <button className="btn-primary mt-8 px-6 py-2.5" onClick={endBreak}>
              Return to exam
            </button>
          </div>
        )}
        {view === "done" && (
          <div className="mx-auto max-w-xl pt-16 text-center">
            <p className="text-lg">You have reached the end of the exam.</p>
            <p className="exam-muted mt-2 text-sm">There are no more questions you can visit. Select Finish exam to end the exam and see your score.</p>
            <button className="btn-primary mt-8 px-6 py-2.5" onClick={() => setDialog("finish")} disabled={finishing}>
              Finish exam
            </button>
          </div>
        )}
      </main>

      {/* bottom bar */}
      <footer className="flex items-end justify-between border-t px-6 py-3" style={{ borderColor: "var(--exam-box-line)" }}>
        <div className="flex gap-3">
          <button className="exam-tool" onClick={() => setTool(tool === "help" ? null : "help")}>
            <span className="text-2xl leading-none font-bold">?</span>
            <span>Help</span>
          </button>
          <button className="exam-tool" onClick={() => setTool(tool === "calc" ? null : "calc")}>
            <span className="text-2xl leading-none">▦</span>
            <span>Calculator</span>
          </button>
          <button className="exam-tool" onClick={() => setTool(tool === "scheme" ? null : "scheme")}>
            <span className="text-2xl leading-none">🖵</span>
            <span>Color scheme</span>
          </button>
          <button className="exam-tool" disabled={view !== "question" || !q || !responses[qid]} onClick={() => setDialog("reset")}>
            <span className="text-2xl leading-none">↻</span>
            <span>Reset</span>
          </button>
          <button className="exam-tool" onClick={() => setTool(tool === "board" ? null : "board")}>
            <span className="text-2xl leading-none">✎</span>
            <span>Whiteboard</span>
          </button>
          <button className="exam-tool" disabled={view !== "question" || sec?.kind === "solution" || finishing} onClick={() => setDialog("break")}>
            <span className="text-2xl leading-none">⏸</span>
            <span>Take a break</span>
          </button>
        </div>
        {view === "question" && (
          <div className="flex gap-4">
            <button className="exam-tool" onClick={goPrev} disabled={busy || sec?.kind === "solution" || idx <= Math.max(lockedBefore, sec?.start ?? 0)}>
              <span className="exam-circle text-lg">←</span>
              <span>Previous</span>
            </button>
            <button className="exam-tool" onClick={goNext} disabled={busy || finishing}>
              <span className="exam-circle text-lg">→</span>
              <span>Next</span>
            </button>
          </div>
        )}
      </footer>

      {/* tools */}
      {tool === "calc" && <Calculator onClose={() => setTool(null)} />}
      {tool === "board" && <Whiteboard onClose={() => setTool(null)} />}
      {tool === "scheme" && (
        <Modal title="Color scheme" onClose={() => setTool(null)}>
          <div className="space-y-2">
            {SCHEMES.map((sc) => (
              <label key={sc.id} className="flex items-center gap-2">
                <input type="radio" name="scheme" checked={scheme === sc.id} onChange={() => setScheme(sc.id)} />
                {sc.label}
              </label>
            ))}
          </div>
        </Modal>
      )}
      {tool === "help" && (
        <Modal title="Help" onClose={() => setTool(null)} wide>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Select an answer, then select Next. Your answers are saved as you go.</li>
            <li>Review later marks a question so you can find it on the review screen. Comment later lets you comment on it after the exam.</li>
            <li>The ↶ button, or Next on the last question of a section, opens the review screen. From there you can review all, incomplete or marked questions, and end the section.</li>
            <li>When you end a section you cannot return to it. In a problem-solution set you cannot return to a question once you answer it.</li>
            <li>For drag-and-drop questions you can drag, or select a value and then select a target.</li>
            <li>Take a break locks the questions you have seen. The clock keeps running.</li>
            <li>Stay in full screen and in this window. Leaving it is recorded as a strike; at {state.exam.maxStrikes} strikes the exam ends.</li>
          </ul>
        </Modal>
      )}

      {/* dialogs */}
      {dialog === "reset" && (
        <Modal
          title="Reset answer"
          onClose={() => setDialog(null)}
          actions={
            <>
              <button className="btn-secondary" onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  setAnswer(null);
                  setDialog(null);
                }}
              >
                Reset
              </button>
            </>
          }
        >
          Clear your answer to this question?
        </Modal>
      )}
      {dialog === "endSection" && (
        <Modal
          title="End section"
          onClose={() => setDialog(null)}
          actions={
            <>
              <button className="btn-secondary" onClick={() => setDialog(null)}>
                No
              </button>
              <button className="btn-primary" onClick={endSection}>
                Yes
              </button>
            </>
          }
        >
          <p>After you end this section, you will NOT be able to return to it or change your answers.</p>
          <p className="mt-2">Do you want to end this section?</p>
        </Modal>
      )}
      {dialog === "finish" && (
        <Modal
          title="End exam"
          onClose={() => setDialog(null)}
          actions={
            <>
              <button className="btn-secondary" onClick={() => setDialog(null)}>
                No
              </button>
              <button className="btn-primary" onClick={finish} disabled={finishing}>
                Yes, end the exam
              </button>
            </>
          }
        >
          <p>After you end the exam, you will not be able to change any answers.</p>
          <p className="mt-2">
            Unanswered questions: {form.items.reduce((n, _, i) => n + (i >= lockedBefore && !answered(i) ? 1 : 0), 0)} (in this section)
          </p>
          <p className="mt-2">Do you want to end the exam?</p>
        </Modal>
      )}
      {dialog === "break" && (
        <Modal
          title="Take a break"
          onClose={() => setDialog(null)}
          actions={
            <>
              <button className="btn-secondary" onClick={() => setDialog(null)}>
                Return to exam
              </button>
              <button className="btn-primary" onClick={startBreak}>
                Start break
              </button>
            </>
          }
        >
          <ul className="space-y-1">
            <li>Questions seen: {seenCount}</li>
            <li>Unanswered: {Array.from({ length: seenCount }, (_, i) => i).filter((i) => i >= lockedBefore && !answered(i)).length}</li>
            <li>Marked for review: {flags.filter((i) => i >= lockedBefore && i < seenCount).length}</li>
          </ul>
          <p className="mt-3 font-semibold">If you take a break, you will NOT be able to return to the {seenCount} question(s) you have already seen.</p>
          <p className="mt-2">The exam clock keeps running during the break.</p>
        </Modal>
      )}

      {/* monitoring overlays */}
      {proctorActive && !fullscreen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-6 text-white">
          <div className="max-w-md text-center">
            <p className="text-2xl font-semibold">Return to full screen</p>
            <p className="mt-3 text-sm text-white/80">
              The exam must stay in full screen. Leaving full screen is recorded as a strike. The exam clock is still running.
            </p>
            <button className="btn-primary mt-6 px-6 py-2.5" onClick={enterFullscreen}>
              Return to full screen
            </button>
          </div>
        </div>
      )}
      {warning && (
        <Modal
          title="Exam rule breach recorded"
          actions={
            <button className="btn-primary" onClick={() => setWarning(null)}>
              I understand
            </button>
          }
        >
          <p className="font-semibold">{warning.label}.</p>
          <p className="mt-2">
            This is strike {warning.strikes} of {state.exam.maxStrikes}. At {state.exam.maxStrikes} strikes your exam is ended immediately and not scored.
          </p>
        </Modal>
      )}
      {idle && proctorActive && fullscreen && !warning && (
        <Modal
          title="Are you still there?"
          actions={
            <button className="btn-primary" onClick={clearIdle}>
              Continue
            </button>
          }
        >
          There has been no activity for several minutes. The exam clock is still running.
        </Modal>
      )}
      {finishing && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 text-white">
          <p className="text-lg">{remaining <= 0 ? "Time is up. Submitting your exam…" : "Ending the exam…"}</p>
        </div>
      )}
      {notice && (
        <div className="fixed top-4 left-1/2 z-[65] -translate-x-1/2 rounded-sm bg-[#323130] px-4 py-2 text-sm text-white shadow-lg" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}

function ReviewScreen({
  section,
  items,
  questions,
  answered,
  flags,
  isLast,
  onOpen,
  onFilter,
  onEnd,
}: {
  section: FormSection;
  items: number[];
  questions: PublicQuestion[];
  answered: (i: number) => boolean;
  flags: number[];
  isLast: boolean;
  onOpen: (i: number, f: Filter) => void;
  onFilter: (f: Filter) => void;
  onEnd: () => void;
}) {
  const incomplete = items.filter((i) => !answered(i)).length;
  const marked = items.filter((i) => flags.includes(i)).length;
  return (
    <div className="max-w-5xl pt-2">
      <p className="text-sm">
        Below is a list of the questions in this {section.kind === "case" ? "case study" : "section"}. Select a question to go back to it. Questions you
        have not answered are shown as incomplete.
      </p>
      <p className="mt-1 text-sm font-semibold">After you end the {section.kind === "case" ? "case study" : "section"}, you will not be able to return to it.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="exam-option rounded-[2px] px-3 py-1.5 text-sm" onClick={() => onFilter("all")}>
          Review all
        </button>
        <button className="exam-option rounded-[2px] px-3 py-1.5 text-sm" onClick={() => onFilter("incomplete")}>
          Review incomplete ({incomplete})
        </button>
        <button className="exam-option rounded-[2px] px-3 py-1.5 text-sm" onClick={() => onFilter("marked")}>
          Review marked ({marked})
        </button>
        <button className="ml-auto rounded-[2px] border-2 px-4 py-1.5 text-sm font-semibold" style={{ borderColor: "var(--exam-fg)" }} onClick={onEnd}>
          {isLast ? "End exam" : "End review"}
        </button>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => (
          <button key={i} onClick={() => onOpen(i, null)} className="flex items-center justify-between border-b py-2 text-left text-sm hover:underline" style={{ borderColor: "var(--exam-box-line)" }}>
            <span className="truncate pr-3">
              Question {i + 1}
              <span className="exam-muted ml-2 text-xs">{questions[i]?.stem.slice(0, 40)}…</span>
            </span>
            <span className="flex shrink-0 gap-2 text-xs">
              {!answered(i) && <span style={{ color: "#d13438" }}>Incomplete</span>}
              {flags.includes(i) && <span className="font-semibold">⚑ Review later</span>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function SectionIntro({ section, onContinue }: { section: FormSection; onContinue: () => void }) {
  return (
    <div className="max-w-3xl space-y-3 pt-4 text-[15px] leading-relaxed">
      {section.kind === "case" ? (
        <>
          <p className="text-xl font-light">Case study</p>
          <p>
            This is a case study. Case studies are not timed separately; you can use as much exam time as you like on each
            case. However, there may be more case studies and sections in this exam, so manage your time.
          </p>
          <p>
            To answer the questions in this case study, use the information in the case study. Case studies can include
            exhibits and other resources that give more detail about the scenario. Each question is independent of the
            others in this case study.
          </p>
          <p>
            At the end of this case study, a review screen appears. On it you can review your answers and make changes before
            you move to the next section. After you begin a new section, you cannot return to this section.
          </p>
          <p>
            To view the case study, select the <b>Case study</b> button at the top right of a question. Select <b>Question</b> to
            return to the question.
          </p>
        </>
      ) : (
        <>
          <p className="text-xl font-light">Problem-solution set</p>
          <p>
            The questions in this section are part of a series that presents the same scenario. Each question in the series
            contains a unique solution that might meet the stated goals. Some question sets might have more than one correct
            solution, while others might not have a correct solution.
          </p>
          <p className="font-semibold">
            After you answer a question in this section, you will NOT be able to return to it. These questions do not appear on
            a review screen, and you cannot take a break in the middle of this section.
          </p>
        </>
      )}
      <button className="btn-primary mt-4" onClick={onContinue}>
        {section.kind === "case" ? "Start the case study" : "Start the section"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- after the exam

function PostExam({ state, call }: { state: AttemptState; call: Call }) {
  const a = state.attempt;
  const flagged = a.commentFlags.filter((i) => state.questions[i]);
  const [step, setStep] = useState<"comments" | "survey">(flagged.length ? "comments" : "survey");
  const [comments, setComments] = useState<Record<string, string>>(a.itemComments ?? {});
  const [survey, setSurvey] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  useEffect(() => {
    exitFullscreen();
  }, []);

  const done = async () => {
    setBusy(true);
    try {
      await call("feedback", { itemComments: comments, survey });
    } catch {
      /* feedback is optional */
    }
    router.push(`/results/${a.id}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-wash">
      <header className="border-b border-line bg-white">
        <div className="mx-auto max-w-4xl px-4 py-4">
          <p className="text-xs text-muted">{state.exam.code}</p>
          <p className="text-xl font-semibold">{a.status === "expired" ? "Time is up. Your exam has ended." : "Your exam has ended."}</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        {step === "comments" ? (
          <div className="card p-6">
            <h1 className="text-xl font-semibold">Comments</h1>
            <p className="mt-1 text-sm text-muted">
              You marked these questions with Comment later. You can leave a comment about each one (for example, if you
              think it is unclear). You cannot change your answers.
            </p>
            <div className="mt-5 space-y-5">
              {flagged.map((i) => {
                const q = state.questions[i];
                return (
                  <div key={i} className="rounded-sm border border-line p-4">
                    <p className="text-sm font-semibold">Question {i + 1}</p>
                    <p className="mt-1 line-clamp-3 text-sm text-muted">{q.stem}</p>
                    <textarea
                      className="input mt-3 h-24"
                      maxLength={2000}
                      placeholder="Your comment (optional)"
                      value={comments[String(q.id)] ?? ""}
                      onChange={(e) => setComments({ ...comments, [String(q.id)]: e.target.value })}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-6 flex justify-end">
              <button className="btn-primary" onClick={() => setStep("survey")}>
                Next
              </button>
            </div>
          </div>
        ) : (
          <div className="card p-6">
            <h1 className="text-xl font-semibold">Short survey</h1>
            <p className="mt-1 text-sm text-muted">Optional. Your answers help us improve the simulator.</p>
            <div className="mt-5 space-y-5 text-sm">
              {[
                ["prep", "How many hours did you study for this exam?", ["Under 10", "10–30", "30–60", "Over 60"]],
                ["difficulty", "How difficult was this exam?", ["Very easy", "Easy", "About right", "Hard", "Very hard"]],
                ["realism", "How well did the simulator prepare you for the real exam experience?", ["Not at all", "A little", "Well", "Very well"]],
              ].map(([key, label, opts]) => (
                <fieldset key={key as string}>
                  <legend className="font-semibold">{label as string}</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(opts as string[]).map((o) => (
                      <label key={o} className={`cursor-pointer rounded-sm border px-3 py-1.5 ${survey[key as string] === o ? "border-brand bg-brand/10" : "border-line"}`}>
                        <input type="radio" className="sr-only" name={key as string} onChange={() => setSurvey({ ...survey, [key as string]: o })} />
                        {o}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <div>
                <label className="label" htmlFor="fb">
                  Anything else? (optional)
                </label>
                <textarea id="fb" className="input h-20" maxLength={1000} onChange={(e) => setSurvey({ ...survey, note: e.target.value })} />
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button className="btn-primary" onClick={done} disabled={busy}>
                {busy ? "Please wait…" : "View my score report"}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
