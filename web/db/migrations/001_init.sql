-- Arodonna Exam Simulator: initial schema.
-- Answer keys live in questions.answer and are only ever read on the server.

create table if not exists users (
  id            bigserial primary key,
  email         text not null unique,
  name          text not null,
  password_hash text not null,
  role          text not null default 'candidate' check (role in ('candidate', 'admin')),
  created_at    timestamptz not null default now()
);

create table if not exists exams (
  id                 bigserial primary key,
  code               text not null unique,
  title              text not null,
  level              text not null default 'fundamentals' check (level in ('fundamentals', 'associate', 'expert')),
  description        text not null default '',
  duration_minutes   int  not null,
  seat_minutes       int  not null,
  question_count     int  not null,
  passing_score      int  not null default 700,
  -- [{ "key": "cloud", "name": "Describe cloud concepts", "min": 25, "max": 30 }]
  domains            jsonb not null default '[]',
  -- how many problem-solution sets and case studies a form includes
  solution_sets      int  not null default 0,
  case_studies       int  not null default 0,
  -- anti-cheating: strikes before the exam is revoked
  max_strikes        int  not null default 3,
  published          boolean not null default false,
  created_at         timestamptz not null default now()
);

create table if not exists case_studies (
  id         bigserial primary key,
  exam_id    bigint not null references exams(id) on delete cascade,
  ref        text not null,
  title      text not null,
  -- [{ "title": "Overview", "body": "..." }, ...]
  tabs       jsonb not null default '[]',
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (exam_id, ref)
);

create table if not exists questions (
  id             bigserial primary key,
  exam_id        bigint not null references exams(id) on delete cascade,
  ref            text not null,
  domain_key     text not null,
  type           text not null check (type in ('single', 'multi', 'yesno', 'order', 'match', 'dropdown', 'solution')),
  stem           text not null,
  -- public part sent to candidates (options, statements, items, slots ...)
  content        jsonb not null default '{}',
  -- private answer key, never sent before the exam is scored
  answer         jsonb not null,
  explanation    text not null default '',
  reference_url  text not null default '',
  case_study_id  bigint references case_studies(id) on delete cascade,
  -- problem-solution series share a set key and a goal statement
  set_key        text,
  set_order      int not null default 0,
  active         boolean not null default true,
  created_at     timestamptz not null default now()
);
create unique index if not exists questions_ref_idx on questions(exam_id, ref);
create index if not exists questions_exam_idx on questions(exam_id) where active;
create index if not exists questions_case_idx on questions(case_study_id);
create index if not exists questions_set_idx on questions(exam_id, set_key);

create table if not exists attempts (
  id               bigserial primary key,
  user_id          bigint not null references users(id) on delete cascade,
  exam_id          bigint not null references exams(id) on delete cascade,
  status           text not null default 'checkin'
                   check (status in ('checkin', 'in_progress', 'submitted', 'expired', 'revoked', 'abandoned')),
  -- the assembled form: sections with question ids and option orders
  form             jsonb not null default '{}',
  responses        jsonb not null default '{}',
  flags            jsonb not null default '[]',
  -- index of the first question the candidate may still visit (moves on breaks and locked sections)
  locked_before    int not null default 0,
  current_index    int not null default 0,
  max_seen         int not null default 0,
  -- only the browser session holding this token may act on the attempt
  session_token    text,
  checkin          jsonb not null default '{}',
  strikes          int not null default 0,
  started_at       timestamptz,
  deadline         timestamptz,
  last_seen_at     timestamptz,
  submitted_at     timestamptz,
  score            int,
  passed           boolean,
  result           jsonb,
  comment_flags    jsonb not null default '[]',
  item_comments    jsonb not null default '{}',
  survey           jsonb,
  revoked_reason   text,
  created_at       timestamptz not null default now()
);
create index if not exists attempts_user_idx on attempts(user_id, created_at desc);
create unique index if not exists attempts_one_active
  on attempts(user_id) where status in ('checkin', 'in_progress');

create table if not exists integrity_events (
  id          bigserial primary key,
  attempt_id  bigint not null references attempts(id) on delete cascade,
  kind        text not null,
  severity    text not null default 'info' check (severity in ('info', 'warning', 'strike')),
  detail      text not null default '',
  at          timestamptz not null default now()
);
create index if not exists integrity_attempt_idx on integrity_events(attempt_id, at);

create table if not exists schema_migrations (
  name       text primary key,
  applied_at timestamptz not null default now()
);
