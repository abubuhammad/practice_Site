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
- `PAYSTACK_SECRET_KEY`: Paystack secret key (test key `sk_test_…` while testing, live key `sk_live_…` to take real money). Without it, the paid plans show an error and only the free exam works.
- `PRICE_MONTHLY_NGN`, `PRICE_LIFETIME_NGN` (optional; default 7500 and 20000)
- `PAYSTACK_MONTHLY_PLAN` (optional): a Paystack plan code. If unset, the site finds or creates a monthly plan named "Arodonna Exam Simulator Monthly" at the monthly price.
- `APP_URL` (optional): the public address, used for Paystack's return link. Defaults to the address of the request.

## Payments

Every account gets one free exam (an exam counts once its clock starts). After that, candidates need a monthly subscription (renews by card through a Paystack plan) or lifetime access (one payment). Admins can give or remove access on the Users page.

In the Paystack dashboard, set the webhook URL to `https://<your site>/api/paystack/webhook`. Renewals, cancellations and failed renewal payments arrive there. The payment tests (`tests/e2e-billing.test.mjs`) run against a mock Paystack; see the comment at the top of that file.

## Adding or editing questions

Admins can edit questions in the browser (Admin → an exam), or import a content file (Admin → Import content). The format is the one used in `web/content/`; the editor's "New question" menu shows a template for each question type.
