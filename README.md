# Arodonna Exam Simulator

A practice site that simulates the online proctored experience of Microsoft certification exams: check-in, exam rules, timed sections, problem-solution sets that lock once answered, case studies, review screen, breaks, scaled scoring (1–1000, pass at 700) and a score report by skill area.

There is no camera proctoring. Instead the exam runs in full screen and records integrity events (leaving full screen, switching tabs, a second screen, opening the exam in a second window, copy/paste and more). Three strikes end the exam without a score.

All questions are original practice questions written from Microsoft's public skills outlines. This site is not affiliated with or endorsed by Microsoft or Pearson VUE, and it contains no real exam content.

Exams included: AZ-900, DP-900 and AZ-104.

## Layout

The app lives in [`web/`](web/): Next.js (App Router), PostgreSQL through `postgres`, cookie sessions with `jose`.

| Path | What it holds |
| --- | --- |
| `web/content/*.json` | Question banks, one file per exam |
| `web/db/migrations/` | Database schema |
| `web/scripts/` | `migrate.mjs` (apply schema), `seed.ts` (import the question banks) |
| `web/src/lib/grading.ts` | Scoring rules |
| `web/src/lib/attempts.ts` | Building exam forms, integrity strikes, finishing attempts |
| `web/src/components/exam/` | The exam screen |

## Running locally

Requires Node 22 or later and a PostgreSQL database.

```sh
cd web
npm install
# create web/.env.local with:
#   DATABASE_URL=postgres://user:password@localhost:5432/practice_sim
#   SESSION_SECRET=<at least 32 random characters>
#   ADMIN_EMAILS=<your email>   # whoever registers or signs in with it becomes admin
npm run db:migrate
npm run db:seed
npm run dev
```

Checks: `npm run typecheck`, `npx eslint src tests`, `npm test`. The end-to-end API tests run when `E2E_BASE_URL` points to a local dev server, for example `E2E_BASE_URL=http://localhost:3000 node --test tests/e2e-api.test.mjs`. They only run against localhost.

## Hosting

On Vercel, set the project's root directory to `web`. Environment variables:

- `DATABASE_URL`: the pooled connection (for Supabase, the transaction pooler on port 6543)
- `DIRECT_URL`: the direct connection, used by the migrate and seed scripts
- `SESSION_SECRET`, `ADMIN_EMAILS`
- `DB_POOL_SIZE` (optional, default 3)

## Adding or editing questions

Admins can edit questions in the browser (Admin → an exam), or import a content file (Admin → Import content). The format is the one used in `web/content/`; the editor's "New question" menu shows a template for each question type.
