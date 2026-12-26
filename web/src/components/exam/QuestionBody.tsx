"use client";

import { useState } from "react";
import type { Choice, PublicQuestion, Response } from "@/lib/types";

const LETTERS = "ABCDEFGHIJ";

type Key = Record<string, unknown> | null;

type Props = {
  q: PublicQuestion;
  value: Response | undefined;
  onChange: (v: Response | null) => void;
  disabled?: boolean;
  /** review mode: highlight the answer key */
  answerKey?: Key;
};

export function Paragraphs({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`space-y-3 ${className}`}>
      {text
        .split(/\n{2,}|\n/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i} className="whitespace-pre-wrap">
            {p}
          </p>
        ))}
    </div>
  );
}

export function Exhibit({ text }: { text?: string }) {
  if (!text) return null;
  return <pre className="exam-option overflow-x-auto rounded-sm p-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">{text}</pre>;
}

export function QuestionBody(props: Props) {
  const { q } = props;
  return (
    <div className="space-y-4 text-[15px] leading-relaxed">
      {q.type === "solution" ? <SolutionHeader q={q} /> : <Paragraphs text={q.stem} />}
      <Exhibit text={q.content.exhibit} />
      {q.points > 1 && q.type !== "multi" && (
        <p className="exam-muted text-sm">NOTE: Each correct selection is worth one point.</p>
      )}
      {(q.type === "single" || q.type === "solution") && <SingleChoice {...props} />}
      {q.type === "multi" && <MultiChoice {...props} />}
      {q.type === "yesno" && <YesNo {...props} />}
      {q.type === "order" && <BuildList {...props} />}
      {q.type === "match" && <DragMatch {...props} />}
      {q.type === "dropdown" && <Dropdowns {...props} />}
    </div>
  );
}

function SolutionHeader({ q }: { q: PublicQuestion }) {
  return (
    <div className="space-y-3">
      <p className="exam-muted text-sm">
        Note: This question is part of a series of questions that present the same scenario. Each question in the series
        contains a unique solution that might meet the stated goals. Some question sets might have more than one correct
        solution, while others might not have a correct solution.
      </p>
      <p className="exam-muted text-sm">
        After you answer a question in this section, you will NOT be able to return to it. As a result, these questions
        will not appear in the review screen.
      </p>
      {q.content.goal && <Paragraphs text={q.content.goal} />}
      <Paragraphs text={`Solution: ${q.stem}`} />
      <p>Does this meet the goal?</p>
    </div>
  );
}

function OptionRow({
  letter,
  text,
  selected,
  kind,
  onClick,
  disabled,
  mark,
}: {
  letter: string;
  text: string;
  selected: boolean;
  kind: "radio" | "checkbox";
  onClick: () => void;
  disabled?: boolean;
  mark?: "right" | "wrong" | "missed";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 text-left disabled:cursor-default"
      role={kind}
      aria-checked={selected}
    >
      <span className="flex w-12 shrink-0 items-center gap-1.5 text-sm">
        <span
          className={`inline-flex h-3.5 w-3.5 items-center justify-center border ${kind === "radio" ? "rounded-full" : "rounded-[2px]"}`}
          style={{ borderColor: "var(--exam-fg)" }}
        >
          {selected && (
            <span
              className={kind === "radio" ? "h-2 w-2 rounded-full" : "h-2 w-2"}
              style={{ background: "var(--exam-fg)" }}
            />
          )}
        </span>
        {letter}.
      </span>
      <span
        className="exam-option flex-1 rounded-[2px] px-3 py-2 text-sm"
        data-selected={selected}
        style={
          mark === "right"
            ? { borderColor: "#107c10", boxShadow: "0 0 0 1px #107c10" }
            : mark === "wrong"
              ? { borderColor: "#c50f1f", boxShadow: "0 0 0 1px #c50f1f" }
              : mark === "missed"
                ? { borderColor: "#107c10", borderStyle: "dashed" }
                : undefined
        }
      >
        {text}
        {mark === "right" && <span className="ml-2 text-xs font-semibold text-ok">✓ correct</span>}
        {mark === "missed" && <span className="ml-2 text-xs font-semibold text-ok">correct answer</span>}
      </span>
    </button>
  );
}

function SingleChoice({ q, value, onChange, disabled, answerKey }: Props) {
  const options: Choice[] = q.type === "solution" ? [{ id: "yes", text: "Yes" }, { id: "no", text: "No" }] : (q.content.options ?? []);
  const correct = answerKey?.correct as string | undefined;
  return (
    <div className="space-y-3">
      {options.map((o, i) => (
        <OptionRow
          key={o.id}
          letter={LETTERS[i]}
          text={o.text}
          kind="radio"
          selected={value === o.id}
          disabled={disabled}
          onClick={() => onChange(o.id)}
          mark={answerKey ? (o.id === correct ? (value === o.id ? "right" : "missed") : value === o.id ? "wrong" : undefined) : undefined}
        />
      ))}
    </div>
  );
}

function MultiChoice({ q, value, onChange, disabled, answerKey }: Props) {
  const chosen = Array.isArray(value) ? value : [];
  const limit = q.content.select ?? 2;
  const correct = new Set((answerKey?.correct as string[]) ?? []);
  return (
    <div className="space-y-3">
      <p className="exam-muted text-sm">
        NOTE: Each correct selection is worth one point. Choose {limit === 2 ? "two" : limit === 3 ? "three" : limit === 4 ? "four" : limit}.
      </p>
      {(q.content.options ?? []).map((o, i) => {
        const on = chosen.includes(o.id);
        return (
          <OptionRow
            key={o.id}
            letter={LETTERS[i]}
            text={o.text}
            kind="checkbox"
            selected={on}
            disabled={disabled}
            onClick={() => {
              if (on) onChange(chosen.filter((c) => c !== o.id));
              else if (chosen.length < limit) onChange([...chosen, o.id]);
            }}
            mark={answerKey ? (correct.has(o.id) ? (on ? "right" : "missed") : on ? "wrong" : undefined) : undefined}
          />
        );
      })}
    </div>
  );
}

function YesNo({ q, value, onChange, disabled, answerKey }: Props) {
  const v = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, boolean>;
  const key = (answerKey?.values as Record<string, boolean>) ?? null;
  return (
    <div className="space-y-2">
      <p className="text-sm">For each of the following statements, select Yes if the statement is true. Otherwise, select No.</p>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="border px-3 py-2 text-left" style={{ borderColor: "var(--exam-box-line)" }}>
              Statements
            </th>
            <th className="w-16 border px-2 py-2" style={{ borderColor: "var(--exam-box-line)" }}>
              Yes
            </th>
            <th className="w-16 border px-2 py-2" style={{ borderColor: "var(--exam-box-line)" }}>
              No
            </th>
          </tr>
        </thead>
        <tbody>
          {(q.content.statements ?? []).map((s) => (
            <tr key={s.id}>
              <td className="border px-3 py-2" style={{ borderColor: "var(--exam-box-line)" }}>
                {s.text}
                {key && (
                  <span className={`ml-2 text-xs font-semibold ${v[s.id] === key[s.id] ? "text-ok" : "text-bad"}`}>
                    (answer: {key[s.id] ? "Yes" : "No"})
                  </span>
                )}
              </td>
              {[true, false].map((choice) => (
                <td key={String(choice)} className="border text-center" style={{ borderColor: "var(--exam-box-line)" }}>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`${s.text}: ${choice ? "Yes" : "No"}`}
                    onClick={() => onChange({ ...v, [s.id]: choice })}
                    className="inline-flex h-4 w-4 items-center justify-center rounded-full border"
                    style={{ borderColor: "var(--exam-fg)" }}
                  >
                    {v[s.id] === choice && <span className="h-2 w-2 rounded-full" style={{ background: "var(--exam-fg)" }} />}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex-1">
      <p className="mb-2 text-sm font-semibold">{title}</p>
      <div className="exam-option min-h-48 space-y-2 rounded-[2px] p-2">{children}</div>
    </div>
  );
}

function Tile({
  text,
  active,
  onClick,
  draggable,
  onDragStart,
  disabled,
}: {
  text: string;
  active?: boolean;
  onClick?: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      draggable={draggable && !disabled}
      onDragStart={onDragStart}
      className="exam-option block w-full rounded-[2px] px-3 py-1.5 text-left text-sm disabled:cursor-default"
      data-selected={active}
    >
      {text}
    </button>
  );
}

/** Build list: move the right actions into the answer area and arrange them in order. */
function BuildList({ q, value, onChange, disabled, answerKey }: Props) {
  const placed = Array.isArray(value) ? value : [];
  const items = q.content.items ?? [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const [sel, setSel] = useState<string | null>(null);
  const pick = q.content.pick ?? items.length;
  const pool = items.filter((i) => !placed.includes(i.id));
  const move = (id: string, dir: -1 | 1) => {
    const i = placed.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= placed.length) return;
    const next = [...placed];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const add = (id: string) => {
    if (placed.length >= pick || placed.includes(id)) return;
    onChange([...placed, id]);
    setSel(null);
  };
  const remove = (id: string) => {
    const next = placed.filter((p) => p !== id);
    onChange(next.length ? next : null);
    setSel(null);
  };
  const seq = (answerKey?.sequence as string[]) ?? null;

  return (
    <div className="space-y-3">
      <p className="text-sm">
        To answer, move the appropriate actions from the list of actions to the answer area and arrange them in the correct
        order. {pick < items.length && `(Not all actions are needed. Select ${pick}.)`}
      </p>
      <div className="flex flex-col gap-3 md:flex-row md:items-stretch">
        <Panel title="Actions">
          {pool.map((i) => (
            <Tile
              key={i.id}
              text={i.text}
              disabled={disabled}
              active={sel === i.id}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)}
              onClick={() => setSel(sel === i.id ? null : i.id)}
            />
          ))}
        </Panel>
        <div className="flex flex-row justify-center gap-2 md:flex-col">
          <button type="button" className="exam-circle text-lg" disabled={disabled || !sel || placed.includes(sel)} onClick={() => sel && add(sel)} aria-label="Move to answer area">
            ›
          </button>
          <button type="button" className="exam-circle text-lg" disabled={disabled || !sel || !placed.includes(sel)} onClick={() => sel && remove(sel)} aria-label="Move back to actions">
            ‹
          </button>
          <button type="button" className="exam-circle" disabled={disabled || !sel || !placed.includes(sel)} onClick={() => sel && move(sel, -1)} aria-label="Move up">
            ˄
          </button>
          <button type="button" className="exam-circle" disabled={disabled || !sel || !placed.includes(sel)} onClick={() => sel && move(sel, 1)} aria-label="Move down">
            ˅
          </button>
        </div>
        <div className="flex-1" onDragOver={(e) => e.preventDefault()} onDrop={(e) => !disabled && add(e.dataTransfer.getData("text/plain"))}>
          <Panel title="Answer Area">
            {placed.map((id) => (
              <Tile key={id} text={byId.get(id)?.text ?? id} disabled={disabled} active={sel === id} onClick={() => setSel(sel === id ? null : id)} />
            ))}
          </Panel>
        </div>
      </div>
      {seq && (
        <div className="text-sm">
          <p className="font-semibold text-ok">Correct order:</p>
          <ol className="list-decimal pl-6">
            {seq.map((id) => (
              <li key={id}>{byId.get(id)?.text}</li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/** Drag and drop: place values into the answer-area targets. Click a value, then a target, also works. */
function DragMatch({ q, value, onChange, disabled, answerKey }: Props) {
  const v = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, string>;
  const choices = q.content.choices ?? [];
  const byId = new Map(choices.map((c) => [c.id, c]));
  const [sel, setSel] = useState<string | null>(null);
  const key = (answerKey?.map as Record<string, string>) ?? null;
  const place = (target: string, choice: string) => {
    if (!byId.has(choice)) return;
    onChange({ ...v, [target]: choice });
    setSel(null);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm">
        To answer, drag the appropriate values to the correct targets. Each value may be used once, more than once, or not
        at all.
      </p>
      <div className="flex flex-col gap-4 md:flex-row">
        <Panel title="Values">
          {choices.map((c) => (
            <Tile
              key={c.id}
              text={c.text}
              disabled={disabled}
              active={sel === c.id}
              draggable
              onDragStart={(e) => e.dataTransfer.setData("text/plain", c.id)}
              onClick={() => setSel(sel === c.id ? null : c.id)}
            />
          ))}
        </Panel>
        <div className="flex-[1.4]">
          <p className="mb-2 text-sm font-semibold">Answer Area</p>
          <div className="space-y-2">
            {(q.content.targets ?? []).map((t) => (
              <div key={t.id} className="flex items-center gap-3 text-sm">
                <span className="flex-1">{t.text}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => !disabled && place(t.id, e.dataTransfer.getData("text/plain"))}
                  onClick={() => {
                    if (sel) place(t.id, sel);
                    else if (v[t.id]) {
                      const next = { ...v };
                      delete next[t.id];
                      onChange(Object.keys(next).length ? next : null);
                    }
                  }}
                  className="exam-option min-h-9 w-56 rounded-[2px] px-3 py-1.5 text-left"
                  style={{ borderStyle: v[t.id] ? "solid" : "dashed" }}
                >
                  {v[t.id] ? byId.get(v[t.id])?.text : <span className="exam-muted text-xs">Drop value here</span>}
                </button>
                {key && (
                  <span className={`w-48 text-xs font-semibold ${v[t.id] === key[t.id] ? "text-ok" : "text-bad"}`}>
                    {byId.get(key[t.id])?.text}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Hot area with drop-down menus inside a sentence or table row. */
function Dropdowns({ q, value, onChange, disabled, answerKey }: Props) {
  const v = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, string>;
  const slots = q.content.slots ?? {};
  const key = (answerKey?.map as Record<string, string>) ?? null;
  const parts = (q.content.template ?? "").split(/(\[\[[^\]]+\]\])/g);
  return (
    <div className="space-y-3">
      <p className="text-sm">To answer, select the appropriate options in the answer area.</p>
      <p className="mb-1 text-sm font-semibold">Answer Area</p>
      <div className="exam-option rounded-[2px] p-4 leading-[2.6] whitespace-pre-wrap">
        {parts.map((part, i) => {
          const m = part.match(/^\[\[([^\]]+)\]\]$/);
          if (!m) return <span key={i}>{part}</span>;
          const id = m[1];
          return (
            <span key={i} className="inline-flex flex-col align-middle">
              <select
                disabled={disabled}
                value={v[id] ?? ""}
                onChange={(e) => onChange({ ...v, [id]: e.target.value })}
                className="mx-1 rounded-[2px] border px-2 py-1 text-sm"
                style={{ borderColor: "var(--exam-box-line)", background: "var(--exam-box)", color: "var(--exam-fg)" }}
              >
                <option value="" disabled>
                  ▼
                </option>
                {(slots[id]?.options ?? []).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              {key && <span className={`mx-1 text-xs leading-4 font-semibold ${v[id] === key[id] ? "text-ok" : "text-bad"}`}>{key[id]}</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}
