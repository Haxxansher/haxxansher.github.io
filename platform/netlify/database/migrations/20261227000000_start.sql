CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role text NOT NULL CHECK (role IN ('office','client')),
  name text NOT NULL,
  login text NOT NULL UNIQUE,              -- normalised email or phone in +92... form
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  lang text NOT NULL DEFAULT 'en' CHECK (lang IN ('en','ur')),
  password_hash text,
  disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX ON sessions (user_id);
CREATE TABLE links (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz
);
CREATE TABLE rate_limits (key text PRIMARY KEY, count int NOT NULL, resets_at timestamptz NOT NULL);
CREATE TABLE settings (key text PRIMARY KEY, value jsonb NOT NULL);

CREATE TABLE leads (
  id text PRIMARY KEY,                     -- keeps the ids used by the Register app
  name text NOT NULL,
  phone text NOT NULL DEFAULT '',
  platform text NOT NULL DEFAULT '',
  issue text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','booked','done','active','won','lost','not')),
  date_contacted date,
  followup date,
  next_action text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE lead_notes (
  id bigserial PRIMARY KEY,
  lead_id text NOT NULL REFERENCES leads ON DELETE CASCADE,
  ts text NOT NULL,                        -- as shown in Register, e.g. "05 Sep, 14:20"
  body text NOT NULL,
  UNIQUE (lead_id, ts, body)
);

CREATE TABLE bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  starts_at timestamptz NOT NULL,
  minutes int NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','accepted','confirmed','done','cancelled')),
  mode text NOT NULL CHECK (mode IN ('online','chambers')),
  name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL DEFAULT '',
  place text NOT NULL DEFAULT '',
  timezone text NOT NULL,
  lang text NOT NULL DEFAULT 'en',
  matter text NOT NULL,
  other_party text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  office_note text NOT NULL DEFAULT '',
  client_id uuid REFERENCES users ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_booking_per_time ON bookings (starts_at) WHERE status <> 'cancelled';

CREATE TABLE cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES users ON DELETE RESTRICT,
  title text NOT NULL,
  court text NOT NULL DEFAULT '',
  case_no text NOT NULL DEFAULT '',
  stage text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  next_hearing date,
  hearing_note text NOT NULL DEFAULT '',   -- the client sees this
  office_note text NOT NULL DEFAULT '',    -- the client never sees this
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON cases (client_id);
CREATE TABLE case_updates (
  id bigserial PRIMARY KEY,
  case_id uuid NOT NULL REFERENCES cases ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES users ON DELETE RESTRICT,
  case_id uuid REFERENCES cases ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'document' CHECK (kind IN ('document','receipt')),
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('application/pdf','image/jpeg','image/png')),
  size int NOT NULL,
  parts int NOT NULL,
  ready boolean NOT NULL DEFAULT false,
  uploaded_by uuid REFERENCES users ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON documents (client_id);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES users ON DELETE RESTRICT,
  booking_id uuid UNIQUE REFERENCES bookings ON DELETE SET NULL,
  case_id uuid REFERENCES cases ON DELETE SET NULL,
  description text NOT NULL,
  amount int NOT NULL CHECK (amount > 0),  -- whole rupees
  status text NOT NULL DEFAULT 'due' CHECK (status IN ('due','submitted','paid','cancelled')),
  receipt_id uuid REFERENCES documents ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',           -- the client sees this, e.g. why a receipt was returned
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX ON payments (client_id);

CREATE TABLE reminders (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('hearing','booking')),
  item_id uuid NOT NULL,
  for_date date NOT NULL,                  -- Lahore date of the hearing or consultation
  days_before int NOT NULL,
  client_id uuid REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  emailed_at timestamptz,
  whatsapp_at timestamptz,                 -- when the office tapped the WhatsApp button
  UNIQUE (kind, item_id, for_date, days_before)
);
CREATE TABLE activity (
  id bigserial PRIMARY KEY,
  user_id uuid,
  action text NOT NULL,
  item text NOT NULL DEFAULT '',
  at timestamptz NOT NULL DEFAULT now()
);
