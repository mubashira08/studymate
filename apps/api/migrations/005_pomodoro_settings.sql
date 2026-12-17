-- 005: add pomodoro cycle settings to study_sessions
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS pomodoro_enabled BOOLEAN DEFAULT false;
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS pomodoro_sets_completed INTEGER DEFAULT 0;
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS pomodoro_total_sets INTEGER DEFAULT 4;
