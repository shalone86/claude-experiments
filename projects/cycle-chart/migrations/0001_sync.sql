-- One encrypted chart per sync code. id is a hash made on the phone from the code; the code itself never reaches the server.
CREATE TABLE IF NOT EXISTS charts (id TEXT PRIMARY KEY, data TEXT NOT NULL, rev INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS charts_updated ON charts (updated);
-- Per-address request counters (address hashed; rows older than ~2 hours deleted nightly).
CREATE TABLE IF NOT EXISTS hits (k TEXT PRIMARY KEY, n INTEGER NOT NULL, win INTEGER NOT NULL);
