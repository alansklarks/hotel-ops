-- Per-user startup (landing) page, shown right after login.
-- Existing users start on the dashboard.
ALTER TABLE users ADD COLUMN startup_page TEXT NOT NULL DEFAULT '/dashboard';
