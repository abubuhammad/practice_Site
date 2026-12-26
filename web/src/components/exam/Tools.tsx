"use client";

import { useEffect, useRef, useState } from "react";

export function Modal({
  title,
  children,
  onClose,
  actions,
  wide,
}: {
  title: string;
  children: React.ReactNode;
  onClose?: () => void;
  actions?: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal aria-label={title}>
      <div
        className={`max-h-[90vh] w-full overflow-y-auto rounded-sm border shadow-xl ${wide ? "max-w-3xl" : "max-w-lg"}`}
        style={{ background: "var(--exam-bg, #fff)", color: "var(--exam-fg, #1b1b1b)", borderColor: "var(--exam-box-line, #ccc)" }}
      >
        <div className="flex items-center justify-between border-b px-5 py-3" style={{ borderColor: "var(--exam-box-line, #ccc)" }}>
          <h2 className="text-lg font-semibold">{title}</h2>
          {onClose && (
            <button onClick={onClose} className="text-xl leading-none" aria-label="Close">
              ×
            </button>
          )}
        </div>
        <div className="px-5 py-4 text-sm leading-relaxed">{children}</div>
        {actions && (
          <div className="flex justify-end gap-2 border-t px-5 py-3" style={{ borderColor: "var(--exam-box-line, #ccc)" }}>
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

/** A floating window the candidate can drag by its title bar. */
function Floating({ title, onClose, children, initial }: { title: string; onClose: () => void; children: React.ReactNode; initial: { x: number; y: number } }) {
  const [pos, setPos] = useState(initial);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  useEffect(() => {
    const move = (e: MouseEvent) => {
      if (!drag.current) return;
      setPos({ x: Math.max(0, e.clientX - drag.current.dx), y: Math.max(0, e.clientY - drag.current.dy) });
    };
    const up = () => (drag.current = null);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, []);
  return (
    <div
      className="fixed z-50 rounded-sm border shadow-xl"
      style={{ left: pos.x, top: pos.y, background: "var(--exam-bg)", color: "var(--exam-fg)", borderColor: "var(--exam-box-line)" }}
    >
      <div
        className="flex cursor-move items-center justify-between border-b px-3 py-1.5 text-sm font-semibold"
        style={{ borderColor: "var(--exam-box-line)" }}
        onMouseDown={(e) => (drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y })}
      >
        {title}
        <button onClick={onClose} aria-label="Close" className="ml-4 text-lg leading-none">
          ×
        </button>
      </div>
      {children}
    </div>
  );
}

export function Calculator({ onClose }: { onClose: () => void }) {
  const [display, setDisplay] = useState("0");
  const [acc, setAcc] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const [fresh, setFresh] = useState(true);
  const [memory, setMemory] = useState(0);

  const val = () => parseFloat(display) || 0;
  const show = (n: number) => setDisplay(Number.isFinite(n) ? String(Math.round(n * 1e10) / 1e10) : "Error");
  const apply = (a: number, b: number, o: string) => (o === "+" ? a + b : o === "−" ? a - b : o === "×" ? a * b : b === 0 ? NaN : a / b);

  const press = (k: string) => {
    if (/^[0-9]$/.test(k)) {
      setDisplay(fresh || display === "0" ? k : display + k);
      setFresh(false);
    } else if (k === ".") {
      if (fresh) setDisplay("0.");
      else if (!display.includes(".")) setDisplay(display + ".");
      setFresh(false);
    } else if (["+", "−", "×", "÷"].includes(k)) {
      if (acc !== null && op && !fresh) {
        const r = apply(acc, val(), op);
        show(r);
        setAcc(r);
      } else setAcc(val());
      setOp(k);
      setFresh(true);
    } else if (k === "=") {
      if (acc !== null && op) {
        show(apply(acc, val(), op));
        setAcc(null);
        setOp(null);
        setFresh(true);
      }
    } else if (k === "C") {
      setDisplay("0");
      setAcc(null);
      setOp(null);
      setFresh(true);
    } else if (k === "CE") {
      setDisplay("0");
      setFresh(true);
    } else if (k === "±") show(-val());
    else if (k === "%") show(val() / 100);
    else if (k === "√") {
      show(Math.sqrt(val()));
      setFresh(true);
    } else if (k === "←") setDisplay(display.length > 1 ? display.slice(0, -1) : "0");
    else if (k === "MC") setMemory(0);
    else if (k === "MR") {
      show(memory);
      setFresh(true);
    } else if (k === "M+") setMemory(memory + val());
    else if (k === "M−") setMemory(memory - val());
  };

  const keys = ["MC", "MR", "M+", "M−", "C", "CE", "←", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "±", "0", ".", "=", "√", "%"];
  return (
    <Floating title="Calculator" onClose={onClose} initial={{ x: 40, y: 120 }}>
      <div className="w-64 p-3">
        <div className="exam-option mb-2 truncate rounded-[2px] px-2 py-2 text-right font-mono text-xl">
          {memory !== 0 && <span className="float-left text-xs">M</span>}
          {display}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {keys.map((k) => (
            <button key={k} onClick={() => press(k)} className="exam-option rounded-[2px] py-1.5 text-sm hover:opacity-80">
              {k}
            </button>
          ))}
        </div>
      </div>
    </Floating>
  );
}

/** A scratch whiteboard, like the digital whiteboard in online-proctored exams. Not saved. */
export function Whiteboard({ onClose }: { onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [erase, setErase] = useState(false);
  const ctx = () => canvas.current?.getContext("2d");
  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  return (
    <Floating title="Whiteboard" onClose={onClose} initial={{ x: 320, y: 90 }}>
      <div className="p-2">
        <div className="mb-2 flex gap-2 text-xs">
          <button className={`exam-option rounded-[2px] px-2 py-1 ${!erase ? "font-semibold" : ""}`} onClick={() => setErase(false)}>
            Pen
          </button>
          <button className={`exam-option rounded-[2px] px-2 py-1 ${erase ? "font-semibold" : ""}`} onClick={() => setErase(true)}>
            Eraser
          </button>
          <button
            className="exam-option rounded-[2px] px-2 py-1"
            onClick={() => {
              const c = ctx();
              if (c && canvas.current) c.clearRect(0, 0, canvas.current.width, canvas.current.height);
            }}
          >
            Clear all
          </button>
        </div>
        <canvas
          ref={canvas}
          width={560}
          height={360}
          className="touch-none rounded-[2px] bg-white"
          style={{ border: "1px solid var(--exam-box-line)" }}
          onPointerDown={(e) => {
            drawing.current = true;
            const c = ctx();
            const p = point(e);
            c?.beginPath();
            c?.moveTo(p.x, p.y);
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return;
            const c = ctx();
            if (!c) return;
            const p = point(e);
            c.lineWidth = erase ? 18 : 2;
            c.lineCap = "round";
            c.strokeStyle = "#111";
            c.globalCompositeOperation = erase ? "destination-out" : "source-over";
            c.lineTo(p.x, p.y);
            c.stroke();
          }}
          onPointerUp={() => (drawing.current = false)}
          onPointerLeave={() => (drawing.current = false)}
        />
      </div>
    </Floating>
  );
}

export function Watermark({ text }: { text: string }) {
  const rows = Array.from({ length: 14 });
  return (
    <div className="watermark" aria-hidden>
      <div className="-rotate-[24deg] scale-125 space-y-28 pt-10">
        {rows.map((_, i) => (
          <div key={i} className="text-base whitespace-nowrap" style={{ marginLeft: (i % 2) * -180 }}>
            {Array.from({ length: 6 }).map(() => text).join("                ")}
          </div>
        ))}
      </div>
    </div>
  );
}

export const SCHEMES = [
  { id: "default", label: "Black on white" },
  { id: "dark", label: "White on black" },
  { id: "cream", label: "Black on light yellow" },
  { id: "blue", label: "Dark blue on light blue" },
] as const;
