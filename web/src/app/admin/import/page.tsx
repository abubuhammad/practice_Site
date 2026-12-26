import { ImportForm } from "@/components/admin/ImportForm";

export default function ImportPage() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-semibold">Import content</h1>
      <p className="mt-2 text-sm text-muted">
        Upload or paste a content file: one exam with its settings, case studies and questions. Existing questions are
        updated by their <code>ref</code>, so you can export an exam, edit the file and import it again. Run a check first: nothing
        is saved if any question has a problem.
      </p>
      <ImportForm />
      <details className="card mt-6 p-4 text-sm">
        <summary className="cursor-pointer font-semibold">File format</summary>
        <pre className="mt-3 overflow-x-auto rounded-sm bg-wash p-3 text-xs">{`{
  "exam": { "code": "AZ-900", "title": "…", "level": "fundamentals",
            "durationMinutes": 45, "seatMinutes": 65, "questionCount": 45,
            "passingScore": 700, "solutionSets": 1, "caseStudies": 0, "maxStrikes": 3,
            "published": true,
            "domains": [{ "key": "cloud", "name": "Describe cloud concepts", "min": 25, "max": 30 }] },
  "caseStudies": [{ "ref": "cs1", "title": "Contoso", "tabs": [{ "title": "Overview", "body": "…" }] }],
  "questions": [
    { "ref": "q1", "domain": "cloud", "type": "single", "stem": "…",
      "options": [{ "id": "a", "text": "…" }, { "id": "b", "text": "…" }], "correct": "a",
      "explanation": "…", "reference": "https://learn.microsoft.com/…" },
    { "type": "multi",    "options": […], "correct": ["a", "c"] },
    { "type": "yesno",    "statements": [{ "id": "s1", "text": "…" }], "values": { "s1": true } },
    { "type": "order",    "items": [{ "id": "x", "text": "…" }], "sequence": ["x", "y"] },
    { "type": "match",    "choices": […], "targets": [{ "id": "t1", "text": "…" }], "map": { "t1": "x" } },
    { "type": "dropdown", "template": "Use [[s1]] to …", "slots": { "s1": { "options": ["A", "B"] } }, "map": { "s1": "A" } },
    { "type": "solution", "set": "set1", "order": 1, "goal": "…", "stem": "You do …", "correct": "yes" },
    { "caseStudy": "cs1", … any type … },
    { "exhibit": "optional code or table shown under the stem" }
  ]
}`}</pre>
      </details>
    </div>
  );
}
