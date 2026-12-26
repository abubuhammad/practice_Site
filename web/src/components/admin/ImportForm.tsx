"use client";

import { useState } from "react";

type Report = { exam?: string; created?: number; updated?: number; caseStudies?: number; errors?: string[]; error?: string };

export function ImportForm() {
  const [text, setText] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (dryRun: boolean) => {
    setBusy(true);
    setReport(null);
    let content: unknown;
    try {
      content = JSON.parse(text);
    } catch (e) {
      setReport({ error: `The file is not valid JSON: ${(e as Error).message}` });
      setBusy(false);
      return;
    }
    const res = await fetch("/api/admin/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content, dryRun }),
    });
    setReport(await res.json().catch(() => ({ error: "No response" })));
    setBusy(false);
  };

  return (
    <div className="mt-6 space-y-3">
      <input
        type="file"
        accept=".json,application/json"
        className="text-sm"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setText(await f.text());
        }}
      />
      <textarea className="input h-72 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder="…or paste the JSON here" />
      <div className="flex gap-2">
        <button className="btn-secondary" disabled={busy || !text} onClick={() => run(true)}>
          Check only
        </button>
        <button className="btn-primary" disabled={busy || !text} onClick={() => run(false)}>
          Import
        </button>
      </div>
      {report && (
        <div className={`rounded-sm p-4 text-sm ${report.errors?.length || report.error ? "bg-red-50" : "bg-green-50"}`}>
          {report.error && <p className="text-bad">{report.error}</p>}
          {report.errors && report.errors.length > 0 && (
            <>
              <p className="font-semibold text-bad">{report.errors.length} problem(s). Nothing was saved.</p>
              <ul className="mt-2 list-disc pl-5">
                {report.errors.slice(0, 50).map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </>
          )}
          {report.exam && !report.errors?.length && (
            <p className="text-ok">
              {report.created === 0 && report.updated === 0 && report.caseStudies !== undefined
                ? `${report.exam}: the file is valid.`
                : `${report.exam}: ${report.created} question(s) created, ${report.updated} updated, ${report.caseStudies} case stud(ies).`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
