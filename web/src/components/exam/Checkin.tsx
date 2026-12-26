"use client";

import { useEffect, useState } from "react";
import { enterFullscreen, exitFullscreen, multipleScreens } from "./useProctor";

type ExamInfo = {
  code: string;
  title: string;
  durationMinutes: number;
  seatMinutes: number;
  questionCount: number;
  passingScore: number;
  maxStrikes: number;
};

export function CheckinShell({
  exam,
  step,
  remaining,
  children,
}: {
  exam: ExamInfo;
  step: number;
  remaining: string;
  children: React.ReactNode;
}) {
  const steps = ["System test", "Workspace", "Exam rules", "Agreement", "Tutorial"];
  return (
    <div className="flex min-h-screen flex-col bg-wash">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div>
            <p className="text-xs text-muted">Exam check-in</p>
            <p className="font-semibold">
              {exam.code}: {exam.title}
            </p>
          </div>
          <p className="text-sm">
            Check-in time remaining <span className="font-mono font-semibold text-ok">{remaining}</span>
          </p>
        </div>
        <ol className="mx-auto flex max-w-5xl gap-1 px-4 pb-3 text-xs">
          {steps.map((s, i) => (
            <li
              key={s}
              className={`flex-1 border-t-4 pt-1 ${i < step ? "border-ok text-ok" : i === step ? "border-brand font-semibold" : "border-line text-muted"}`}
            >
              {i + 1}. {s}
            </li>
          ))}
        </ol>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">{children}</main>
    </div>
  );
}

type Check = { id: string; label: string; status: "pending" | "pass" | "warn" | "fail"; note: string };

export function SystemCheck({ serverNow, onDone }: { serverNow: number; onDone: (data: Record<string, unknown>) => void }) {
  const [checks, setChecks] = useState<Check[]>([]);
  const [fsOk, setFsOk] = useState<boolean | null>(null);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const out: Check[] = [];
      const ua = navigator.userAgent;
      const supported = "fullscreenEnabled" in document && document.fullscreenEnabled && typeof fetch === "function";
      const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
      out.push({
        id: "browser",
        label: "Browser",
        status: supported && !mobile ? "pass" : "fail",
        note: mobile
          ? "Phones and tablets are not supported. Use a laptop or desktop computer."
          : supported
            ? "Your browser supports the secure exam mode."
            : "This browser cannot run the exam in full screen. Use a current Chrome, Edge or Firefox.",
      });
      const w = window.screen.width;
      const h = window.screen.height;
      out.push({
        id: "resolution",
        label: "Screen size",
        status: w >= 1024 && h >= 700 ? "pass" : w >= 900 ? "warn" : "fail",
        note: `${w} × ${h}. ${w >= 1024 && h >= 700 ? "Good." : "A screen of at least 1024 × 700 is required."}`,
      });
      const multi = multipleScreens();
      out.push({
        id: "displays",
        label: "Single display",
        status: multi === true ? "fail" : multi === null ? "warn" : "pass",
        note:
          multi === true
            ? "More than one display is connected. Disconnect the extra displays, then run the test again."
            : multi === null
              ? "Your browser cannot report connected displays. Make sure only one display is connected."
              : "Only one display is connected.",
      });
      // connection: three round trips to the exam server
      const times: number[] = [];
      for (let i = 0; i < 3; i++) {
        const t = performance.now();
        try {
          await fetch(`/api/ping?ts=${Date.now()}`, { cache: "no-store" });
          times.push(performance.now() - t);
        } catch {
          times.push(Infinity);
        }
      }
      const ms = Math.round(Math.min(...times));
      out.push({
        id: "network",
        label: "Connection",
        status: !Number.isFinite(ms) ? "fail" : ms < 800 ? "pass" : "warn",
        note: Number.isFinite(ms) ? `Response time ${ms} ms.${ms >= 800 ? " Your connection is slow; the exam may lag." : ""}` : "Cannot reach the exam server.",
      });
      const drift = Math.abs(Date.now() - serverNow) / 1000;
      out.push({
        id: "clock",
        label: "Clock",
        status: drift < 120 ? "pass" : "warn",
        note: drift < 120 ? "Your computer clock is in sync." : "Your computer clock is wrong. The exam uses the server clock, so you can continue.",
      });
      if (!cancelled) {
        setChecks(out);
        setRunning(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [serverNow]);

  const all = [...checks, ...(fsOk === null ? [] : [{ id: "fs", label: "Full screen", status: fsOk ? "pass" : "fail", note: fsOk ? "Full screen works." : "Full screen was blocked. Allow it and try again." } as Check])];
  const failed = all.some((c) => c.status === "fail");
  const ready = !running && fsOk === true && !failed;

  return (
    <div className="card p-6">
      <h1 className="text-2xl font-semibold">System test</h1>
      <p className="mt-2 text-sm text-muted">
        We check that this computer can run the exam. The exam runs in full screen on a single display, and it is monitored
        for rule breaches (no camera or microphone is used).
      </p>
      <ul className="mt-6 divide-y divide-line">
        {(running ? [{ id: "x", label: "Running checks…", status: "pending", note: "" } as Check] : all).map((c) => (
          <li key={c.id} className="flex gap-3 py-3 text-sm">
            <span
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs text-white ${
                c.status === "pass" ? "bg-ok" : c.status === "warn" ? "bg-warn" : c.status === "fail" ? "bg-bad" : "bg-line"
              }`}
            >
              {c.status === "pass" ? "✓" : c.status === "pending" ? "…" : "!"}
            </span>
            <div>
              <p className="font-semibold">{c.label}</p>
              <p className="text-muted">{c.note}</p>
            </div>
          </li>
        ))}
      </ul>
      {!running && fsOk !== true && (
        <div className="mt-4 rounded-sm border border-line bg-wash p-4 text-sm">
          <p className="font-semibold">Test full screen</p>
          <p className="text-muted">The screen will switch to full screen for a moment and then return.</p>
          <button
            className="btn-secondary mt-3"
            onClick={async () => {
              const ok = await enterFullscreen();
              setTimeout(() => exitFullscreen(), 700);
              setFsOk(ok);
            }}
          >
            Test full screen
          </button>
        </div>
      )}
      <div className="mt-6 flex justify-between">
        <button className="btn-secondary" onClick={() => window.location.reload()}>
          Run the test again
        </button>
        <button className="btn-primary" disabled={!ready} onClick={() => onDone({ checks: all.map(({ id, status }) => ({ id, status })) })}>
          Next
        </button>
      </div>
    </div>
  );
}

const WORKSPACE = [
  "I am alone in a private, quiet room, and the door is closed.",
  "My desk and the area around me are clear: no notes, books, papers, pens or whiteboards.",
  "My phone and other devices (tablets, smart watches, other computers) are switched off and out of reach.",
  "I am using a single display. Any extra displays are disconnected.",
  "I have closed every other program, browser tab, chat and screen-sharing app.",
  "I am not wearing headphones, earbuds or a headset.",
  "I will stay at my computer for the whole exam, except during a break started from the exam screen.",
  "I will not read the questions aloud, talk to anyone or ask anyone for help.",
];

export function Workspace({ onDone }: { onDone: (data: Record<string, unknown>) => void }) {
  const [ticked, setTicked] = useState<boolean[]>(WORKSPACE.map(() => false));
  return (
    <div className="card p-6">
      <h1 className="text-2xl font-semibold">Prepare your workspace</h1>
      <p className="mt-2 text-sm text-muted">
        On the real exam a proctor checks your room before you start, and anything on this list can end your exam. Prepare
        your space now and confirm each item.
      </p>
      <ul className="mt-5 space-y-2">
        {WORKSPACE.map((t, i) => (
          <li key={i}>
            <label className="flex cursor-pointer gap-3 rounded-sm border border-line p-3 text-sm hover:bg-wash">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-[#1b5fae]"
                checked={ticked[i]}
                onChange={(e) => setTicked(ticked.map((v, j) => (j === i ? e.target.checked : v)))}
              />
              {t}
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex justify-end">
        <button className="btn-primary" disabled={!ticked.every(Boolean)} onClick={() => onDone({ confirmed: WORKSPACE.length })}>
          Next
        </button>
      </div>
    </div>
  );
}

export function Rules({ exam, onDone }: { exam: ExamInfo; onDone: (data: Record<string, unknown>) => void }) {
  return (
    <div className="card space-y-5 p-6 text-sm">
      <h1 className="text-2xl font-semibold">Exam rules</h1>
      <section>
        <h2 className="text-base font-semibold">Time</h2>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>You have {exam.durationMinutes} minutes for the exam. The clock starts when you start the exam after the tutorial.</li>
          <li>The clock keeps running if you take a break, lose your connection or close the window.</li>
          <li>When time runs out, the exam ends and your answers so far are scored.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-base font-semibold">Questions and sections</h2>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>The exam has about {exam.questionCount} questions in one or more sections.</li>
          <li>In most sections you can mark questions with Review later and return to them from the review screen.</li>
          <li>When you end a section, you cannot return to it.</li>
          <li>In a problem-solution set, you cannot return to a question once you have answered it.</li>
          <li>Some questions are worth more than one point. There is no penalty for a wrong answer, so answer every question.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-base font-semibold">Breaks</h2>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>You can take a break with the Take a break button. You may leave your desk during a break.</li>
          <li>The exam clock does not stop during a break.</li>
          <li>After a break, you cannot return to any question you saw before the break.</li>
          <li>Breaks are not allowed in the middle of a problem-solution set.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-base font-semibold">Monitoring</h2>
        <p className="mt-1">
          The exam runs in full screen and your browser activity is monitored. No camera or microphone is used. The following
          are recorded:
        </p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>
            <b>Strikes:</b> leaving full screen, switching to another tab, window or app, connecting a second display, or opening
            the exam in a second window or device.
          </li>
          <li>
            <b>Warnings:</b> trying to copy, paste, print, take screenshots, open developer tools or use blocked shortcuts, long
            periods without activity, and losing contact with the exam server.
          </li>
          <li>
            At <b>{exam.maxStrikes} strikes</b> your exam is ended immediately and is not scored. Everything recorded appears on
            your score report.
          </li>
        </ul>
      </section>
      <section>
        <h2 className="text-base font-semibold">Scoring</h2>
        <p className="mt-1">Scores run from 1 to 1,000. You need {exam.passingScore} or more to pass.</p>
      </section>
      <div className="flex justify-end">
        <button className="btn-primary" onClick={() => onDone({})}>
          I understand the rules
        </button>
      </div>
    </div>
  );
}

export function Agreement({ name, onAccept, onDecline }: { name: string; onAccept: () => void; onDecline: () => void }) {
  const [confirmDecline, setConfirmDecline] = useState(false);
  return (
    <div className="card p-6 text-sm">
      <h1 className="text-2xl font-semibold">Candidate agreement</h1>
      <p className="mt-2 text-muted">You must accept this agreement before you can start the exam. If you decline, the session ends.</p>
      <div className="mt-4 max-h-80 space-y-3 overflow-y-auto rounded-sm border border-line bg-wash p-4">
        <p>By accepting, I, {name}, agree that:</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>I am the person named on this account, and I will take this exam myself, without help from anyone.</li>
          <li>
            I will keep the exam content confidential. I will not copy, photograph, record, write down, share or publish any
            question, answer or exhibit, in any form, during or after the exam.
          </li>
          <li>
            I will follow the exam rules and keep my workspace as I confirmed it during check-in for the whole exam.
          </li>
          <li>
            I understand that my browser activity during the exam is monitored and recorded, that rule breaches are recorded
            on my score report, and that repeated breaches end the exam without a score.
          </li>
          <li>
            I understand that this is a practice simulation. The questions are original practice questions written for this
            site, not questions from any real certification exam, and my score here does not predict or affect any real
            certification result.
          </li>
        </ol>
      </div>
      <div className="mt-6 flex justify-between">
        <button className="btn-secondary" onClick={() => setConfirmDecline(true)}>
          I decline
        </button>
        <button className="btn-primary" onClick={onAccept}>
          I accept
        </button>
      </div>
      {confirmDecline && (
        <div className="mt-4 rounded-sm border border-bad/40 bg-red-50 p-4">
          <p className="font-semibold text-bad">If you decline, this exam session ends and cannot be restarted.</p>
          <div className="mt-3 flex gap-2">
            <button className="btn-danger" onClick={onDecline}>
              Decline and end session
            </button>
            <button className="btn-secondary" onClick={() => setConfirmDecline(false)}>
              Go back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Tutorial({ exam, onStart, busy, error }: { exam: ExamInfo; onStart: () => void; busy: boolean; error: string }) {
  const parts: [string, string][] = [
    ["Question (of N)", "Shows which question you are on and how many are in the exam."],
    ["Time remaining", "The exam clock. It counts down and keeps running during breaks."],
    ["Review later", "Marks the question so you can find it on the review screen."],
    ["Comment later", "Marks the question so you can leave a comment about it after the exam ends."],
    ["Previous / Next", "Move between questions. Next on the last question of a section opens the review screen."],
    ["Review screen", "Lists the questions in the section, showing which are incomplete or marked. End the section from here."],
    ["Help", "Explains the controls during the exam."],
    ["Calculator", "Opens an on-screen calculator."],
    ["Color scheme", "Changes the text and background colours."],
    ["Reset", "Clears your answer to the current question."],
    ["Whiteboard", "A scratch pad for working out answers. It is not saved."],
    ["Take a break", "Starts a break. Questions you have already seen are then locked."],
  ];
  return (
    <div className="card p-6 text-sm">
      <h1 className="text-2xl font-semibold">Welcome</h1>
      <p className="mt-2">
        This tutorial shows how the exam screen works. It is not timed as part of the exam. When you are ready, start the
        exam: the screen switches to full screen and the {exam.durationMinutes}-minute clock starts.
      </p>
      <div className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {parts.map(([t, d]) => (
          <div key={t} className="rounded-sm border border-line p-3">
            <p className="font-semibold">{t}</p>
            <p className="text-muted">{d}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-sm border border-line bg-wash p-4">
        <p className="font-semibold">Question formats you may see</p>
        <p className="mt-1 text-muted">
          Multiple choice (one answer or several), Yes/No statements, drag and drop, build list (choose and order steps),
          drop-down menus in a sentence (hot area), problem-solution sets, and case studies with tabs of background
          information.
        </p>
      </div>
      {error && <p className="mt-4 rounded-sm bg-red-50 px-3 py-2 text-bad">{error}</p>}
      <div className="mt-6 flex justify-end">
        <button className="btn-primary px-6 py-2.5" disabled={busy} onClick={onStart}>
          {busy ? "Starting…" : "Start the exam"}
        </button>
      </div>
    </div>
  );
}
