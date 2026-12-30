-- Each school is a closed world. In demo mode every visitor gets a private one.
create table if not exists schools (
  id text primary key,
  demo boolean not null default false,
  used_at timestamptz not null default now()
);
create table if not exists users (
  school_id text not null references schools on delete cascade,
  id text not null,
  no text not null,
  name text not null,
  role text not null check (role in ('student', 'invigilator', 'admin')),
  department text not null,
  level text,
  status text not null check (status in ('active', 'pending')),
  sample boolean not null default false,
  reset text check (reset in ('asked', 'approved')),
  password text,
  reset_code text,
  reset_expires timestamptz,
  primary key (school_id, id)
);
create unique index if not exists users_no on users (school_id, upper(no));
-- A number with a password belongs to one account, so sign-in never has to ask for the school.
create unique index if not exists users_login on users (upper(no)) where password is not null;
create table if not exists sessions (
  token text primary key,
  family text not null,
  school_id text not null,
  user_id text not null,
  expires_at timestamptz not null,
  replaced_at timestamptz,
  foreign key (school_id, user_id) references users on delete cascade
);
create index if not exists sessions_family on sessions (family);
create table if not exists offences (
  school_id text not null references schools on delete cascade,
  id text not null,
  position int not null,
  title text not null,
  hint text not null,
  points int not null check (points between 1 and 20),
  primary key (school_id, id)
);
create table if not exists exams (
  school_id text not null references schools on delete cascade,
  id text not null,
  code text not null,
  title text not null,
  hall text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  student_ids text[] not null,
  invigilator_ids text[] not null,
  chief_id text not null,
  officer_id text not null,
  primary key (school_id, id),
  foreign key (school_id, chief_id) references users,
  foreign key (school_id, officer_id) references users
);
create table if not exists cards (
  school_id text not null references schools on delete cascade,
  id text not null,
  ref text not null,
  student_id text not null,
  exam_id text not null,
  offence_id text not null,
  offence text not null,
  points int not null check (points between 1 and 20),
  note text not null,
  photo text,
  issued_by text not null,
  issued_at timestamptz not null,
  signatures jsonb not null,
  status text not null check (status in ('active', 'revoked', 'settled')),
  revoked jsonb,
  appeal jsonb,
  primary key (school_id, id),
  unique (school_id, ref),
  foreign key (school_id, student_id) references users,
  foreign key (school_id, issued_by) references users,
  foreign key (school_id, exam_id) references exams,
  foreign key (school_id, offence_id) references offences
);
-- One active card per student, exam and offence, whatever the code above it does.
create unique index if not exists cards_once on cards (school_id, exam_id, student_id, offence_id) where status = 'active';
create table if not exists cases (
  school_id text not null references schools on delete cascade,
  id text not null,
  student_id text not null,
  opened_at timestamptz not null,
  points int not null,
  state text not null check (state in ('open', 'scheduled', 'closed', 'dropped')),
  hearing_at timestamptz,
  outcome text check (outcome in ('cleared', 'warning', 'suspended')),
  note text,
  closed_at timestamptz,
  primary key (school_id, id),
  foreign key (school_id, student_id) references users
);
create table if not exists attendance (
  school_id text not null,
  exam_id text not null,
  student_id text not null,
  at timestamptz not null,
  primary key (school_id, exam_id, student_id),
  foreign key (school_id, exam_id) references exams on delete cascade,
  foreign key (school_id, student_id) references users on delete cascade
);
create table if not exists sheets (
  school_id text not null references schools on delete cascade,
  id text not null,
  exam_id text not null,
  name text not null,
  taken_by text not null,
  at timestamptz not null,
  uri text not null,
  primary key (school_id, id),
  foreign key (school_id, exam_id) references exams
);
create table if not exists files (
  school_id text not null references schools on delete cascade,
  id text primary key,
  mime text not null,
  bytes bytea not null
);
create table if not exists notices (
  school_id text not null references schools on delete cascade,
  id text not null,
  title text not null,
  body text not null,
  at timestamptz not null,
  by_id text not null,
  primary key (school_id, id)
);
create table if not exists events (
  school_id text not null references schools on delete cascade,
  id text not null,
  at timestamptz not null,
  kind text not null,
  title text not null,
  body text not null,
  by_id text not null,
  to_ids text[] not null,
  card_id text,
  case_id text,
  primary key (school_id, id)
);
create table if not exists seen (
  school_id text not null,
  user_id text not null,
  at timestamptz not null,
  primary key (school_id, user_id),
  foreign key (school_id, user_id) references users on delete cascade
);
