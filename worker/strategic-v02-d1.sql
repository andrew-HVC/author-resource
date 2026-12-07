-- Apply ONLY to the dedicated experimental STRATEGIC_DB.
CREATE TABLE IF NOT EXISTS strategic_v02_events (
  dialogue_id TEXT NOT NULL CHECK (length(dialogue_id) BETWEEN 1 AND 256),
  revision INTEGER NOT NULL CHECK (revision >= 0),
  event_json TEXT NOT NULL CHECK (json_valid(event_json) AND length(CAST(event_json AS BLOB)) <= 1000000),
  PRIMARY KEY (dialogue_id, revision)
) WITHOUT ROWID;
