-- Migration 002: matching, sessions, accountability, chat, ops tables

-- Matching: study requests (pending/accepted/rejected/expired/cancelled)
CREATE TABLE match_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','expired','cancelled')),
  expires_at TIMESTAMPTZ NOT NULL,
  responded_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_match_requests_receiver_status ON match_requests(receiver_id, status);

-- Matching: confirmed matches
CREATE TABLE matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_b_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id UUID NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','blocked')),
  matched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sessions: study sessions
CREATE TABLE study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL DEFAULT 'pair' CHECK (type IN ('pair','group','lobby','alone')),
  subject TEXT NULL,
  topic TEXT NULL,
  location_id UUID NULL REFERENCES locations(id) ON DELETE SET NULL,
  scheduled_start_at TIMESTAMPTZ NULL,
  scheduled_end_at TIMESTAMPTZ NULL,
  actual_start_at TIMESTAMPTZ NULL,
  actual_end_at TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','active','completed','cancelled','no_show','expired')),
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sessions: participants
CREATE TABLE session_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'participant' CHECK (role IN ('host','participant')),
  joined_at TIMESTAMPTZ NULL,
  left_at TIMESTAMPTZ NULL,
  UNIQUE (session_id, user_id)
);

-- Accountability: events (session_completed +10, no_show -20)
CREATE TABLE accountability_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('session_completed','no_show')),
  points_delta INT NOT NULL,
  session_id UUID NULL REFERENCES study_sessions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_accountability_events_user ON accountability_events(user_id);

-- Accountability: cached scores (recomputed by cron, never on-the-fly)
CREATE TABLE accountability_scores (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  reliability INT NOT NULL DEFAULT 100 CHECK (reliability >= 0 AND reliability <= 100),
  focus_ratio NUMERIC(5,4) NOT NULL DEFAULT 0 CHECK (focus_ratio >= 0 AND focus_ratio <= 1),
  score INT NOT NULL DEFAULT 100 CHECK (score >= 0 AND score <= 100),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Accountability: focus timer blocks
CREATE TABLE focus_timers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id UUID NULL REFERENCES study_sessions(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('focus','break')),
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NULL,
  duration_min INT NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT false
);

-- Chat: conversations (temporary at match, 2-day expiry, both-keep -> permanent)
CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL DEFAULT 'direct' CHECK (type IN ('direct','group')),
  connection_type TEXT NOT NULL DEFAULT 'temporary' CHECK (connection_type IN ('temporary','permanent')),
  expires_at TIMESTAMPTZ NULL,
  user_a_keep BOOLEAN NOT NULL DEFAULT false,
  user_b_keep BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  session_id UUID NULL REFERENCES study_sessions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Chat: participants + last read
CREATE TABLE conversation_participants (
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at TIMESTAMPTZ NULL,
  PRIMARY KEY (conversation_id, user_id)
);

-- Chat: messages (text only in MVP)
CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message_type TEXT NOT NULL DEFAULT 'text' CHECK (message_type IN ('text','system')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_chat_messages_conversation_created ON chat_messages(conversation_id, created_at);

-- Ops: in-app notifications
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data JSONB NULL DEFAULT '{}',
  read_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_read ON notifications(user_id, read_at);

-- Ops: app settings
CREATE TABLE app_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
