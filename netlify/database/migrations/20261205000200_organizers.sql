CREATE TABLE family_gift_organizers (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  handle TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  password_hash TEXT NOT NULL
);

CREATE TABLE family_gift_sessions (
  hash TEXT PRIMARY KEY,
  organizer_id TEXT NOT NULL REFERENCES family_gift_organizers(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL
);

CREATE INDEX family_gift_rooms_owner ON family_gift_rooms ((data->>'ownerId'));
