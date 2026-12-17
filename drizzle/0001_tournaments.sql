CREATE TABLE IF NOT EXISTS tournaments (
  code TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL,
  updated INTEGER NOT NULL,
  winner_uid TEXT,
  winner_name TEXT
);
CREATE INDEX IF NOT EXISTS tournaments_winner ON tournaments(winner_uid) WHERE winner_uid IS NOT NULL;
