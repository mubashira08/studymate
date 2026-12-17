-- 004: add pomodoro timer state to study_sessions so both session
-- participants see the same timer and starting/stopping syncs for both
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS pomodoro_remaining_seconds INTEGER DEFAULT 0;
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS pomodoro_is_running BOOLEAN DEFAULT false;
ALTER TABLE study_sessions ADD COLUMN IF NOT EXISTS pomodoro_mode TEXT DEFAULT 'focus' CHECK (pomodoro_mode IN ('focus','break'));
