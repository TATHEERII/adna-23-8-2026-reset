-- Tracks who requested a register closure/reopen so the system can prevent
-- a user from approving their own request and can surface the requester's
-- name in notifications and the UI. Safe to run even if already applied
-- (D1 will error on a duplicate column, which can be ignored).
ALTER TABLE registers ADD COLUMN requested_by TEXT;
