import { requireAdminPage } from "@/lib/auth";
import { notFound } from "next/navigation";
import { ExamEditor } from "@/components/admin/ExamEditor";
import { examAsContent, examRowByCode } from "@/lib/admin";
import { sql } from "@/lib/db";

export default async function AdminExam({ params }: PageProps<"/admin/exams/[code]">) {
  await requireAdminPage(); // before any query (see users/page.tsx)
  const { code } = await params;
  const [content, row] = await Promise.all([examAsContent(code), examRowByCode(code)]);
  if (!content || !row) notFound();
  const ids = await sql<{ id: number; ref: string; used: boolean }[]>`
    select q.id::int, q.ref,
           exists (select 1 from attempts a where a.form -> 'items' @> to_jsonb(q.id)) as used
    from questions q where q.exam_id = ${row.id}`;
  const stats = await sql<{ id: number; seen: number; full: number }[]>`
    with items as (
      select (jsonb_array_elements_text(a.form -> 'items'))::bigint as qid, a.result
      from attempts a where a.exam_id = ${row.id} and a.status in ('submitted', 'expired')
    )
    select qid::int as id, count(*)::int as seen,
           count(*) filter (where (result -> 'perQuestion' -> qid::text ->> 'earned')::int =
                                  (result -> 'perQuestion' -> qid::text ->> 'possible')::int)::int as full
    from items group by qid`;
  return (
    <ExamEditor
      content={content}
      meta={Object.fromEntries(
        ids.map((r) => {
          const s = stats.find((x) => x.id === r.id);
          return [r.ref, { id: r.id, used: r.used, seen: s?.seen ?? 0, full: s?.full ?? 0 }];
        }),
      )}
    />
  );
}
