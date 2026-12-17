-- 003: add session_id to match_requests so the sender can be redirected
-- to the session screen when their request is accepted
ALTER TABLE match_requests ADD COLUMN session_id UUID REFERENCES study_sessions(id);
