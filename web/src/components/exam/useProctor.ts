"use client";

import { useEffect, useRef, useState } from "react";

export type ProctorEvent = { kind: string; detail?: string };

type ScreenWithExtended = Screen & { isExtended?: boolean };
type NavigatorWithKeyboard = Navigator & { keyboard?: { lock?: (keys?: string[]) => Promise<void>; unlock?: () => void } };

export function isFullscreen() {
  return typeof document !== "undefined" && !!document.fullscreenElement;
}

export async function enterFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    // Chromium: holding Escape is then needed to leave full screen, as in a secure browser
    await (navigator as NavigatorWithKeyboard).keyboard?.lock?.(["Escape"]).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export async function exitFullscreen() {
  try {
    (navigator as NavigatorWithKeyboard).keyboard?.unlock?.();
    if (document.fullscreenElement) await document.exitFullscreen();
  } catch {
    /* already out */
  }
}

/** true when the browser reports more than one display; null when it cannot tell. */
export function multipleScreens(): boolean | null {
  const s = (typeof window !== "undefined" ? window.screen : undefined) as ScreenWithExtended | undefined;
  return typeof s?.isExtended === "boolean" ? s.isExtended : null;
}

const IDLE_MS = 3 * 60_000;

/**
 * Watches the candidate's browser during the exam and reports breaches.
 * Nothing is recorded from the camera or microphone: only browser events.
 */
export function useProctor(active: boolean, report: (e: ProctorEvent) => void) {
  const [fullscreen, setFullscreen] = useState(isFullscreen);
  const [idle, setIdle] = useState(false);
  const reportRef = useRef(report);
  useEffect(() => {
    reportRef.current = report;
  });

  useEffect(() => {
    if (!active) return;
    const last: Record<string, number> = {};
    const send = (kind: string, detail?: string, throttleMs = 3000) => {
      const now = Date.now();
      if (now - (last[kind] ?? 0) < throttleMs) return;
      last[kind] = now;
      reportRef.current({ kind, detail });
    };

    // full screen
    const onFs = () => {
      const fs = isFullscreen();
      setFullscreen(fs);
      if (!fs) send("fullscreen_exit");
    };

    // leaving the window
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") send("tab_hidden");
    };
    const onBlur = () => {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (!document.hasFocus() && document.visibilityState === "visible") send("window_blur", "Another window or app took focus");
      }, 1500);
    };
    const onFocus = () => clearTimeout(blurTimer);

    // copying and shortcuts
    const block = (kind: string) => (e: Event) => {
      const t = e.target as HTMLElement | null;
      // typing in the whiteboard or comment boxes is allowed, copying out is not
      if (kind === "paste" && t && (t.tagName === "TEXTAREA" || t.tagName === "INPUT")) return;
      e.preventDefault();
      send(kind);
    };
    const onCopy = block("copy");
    const onCut = block("cut");
    const onPaste = block("paste");
    const onContext = block("context_menu");
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (k === "printscreen") {
        send("print_screen");
        navigator.clipboard?.writeText("").catch(() => {});
        return;
      }
      if (k === "f12" || (mod && e.shiftKey && ["i", "j", "c", "k"].includes(k)) || (mod && k === "u")) {
        e.preventDefault();
        send("devtools");
        return;
      }
      if (mod && ["p", "s", "c", "x", "a", "f", "g"].includes(k) && !(e.target as HTMLElement)?.closest?.("textarea, input")) {
        e.preventDefault();
        send("blocked_shortcut", `${e.metaKey ? "Cmd" : "Ctrl"}+${k.toUpperCase()}`);
      }
    };
    const onBeforePrint = () => send("blocked_shortcut", "Print");

    // idle
    let idleTimer: ReturnType<typeof setTimeout> | undefined;
    const resetIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        setIdle(true);
        send("idle", "No mouse or keyboard activity for 3 minutes", IDLE_MS);
      }, IDLE_MS);
    };
    resetIdle();
    const activity = ["mousemove", "mousedown", "keydown", "wheel", "touchstart"] as const;

    // second display
    const screenCheck = setInterval(() => {
      if (multipleScreens()) send("multi_screen", "window.screen.isExtended is true", 60_000);
    }, 15_000);
    if (multipleScreens()) send("multi_screen", "window.screen.isExtended is true", 60_000);

    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("paste", onPaste);
    document.addEventListener("contextmenu", onContext);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("beforeprint", onBeforePrint);
    activity.forEach((ev) => window.addEventListener(ev, resetIdle, { passive: true }));

    return () => {
      clearTimeout(blurTimer);
      clearTimeout(idleTimer);
      clearInterval(screenCheck);
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("contextmenu", onContext);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("beforeprint", onBeforePrint);
      activity.forEach((ev) => window.removeEventListener(ev, resetIdle));
    };
  }, [active]);

  return { fullscreen, idle, clearIdle: () => setIdle(false) };
}
