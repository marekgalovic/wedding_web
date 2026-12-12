CREATE TABLE IF NOT EXISTS invitations (
  signed_uuid TEXT NOT NULL PRIMARY KEY CHECK (length(signed_uuid) = 64),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  allows_plus_one INTEGER NOT NULL DEFAULT 1 CHECK (allows_plus_one IN (0, 1)),
  attending TEXT CHECK (attending IN ('yes', 'no')),
  party TEXT CHECK (party IN ('solo', 'couple')),
  allergies TEXT CHECK (allergies IN ('yes', 'no')),
  details TEXT CHECK (length(details) <= 250),
  song TEXT CHECK (length(song) <= 150),
  last_visited_at TEXT DEFAULT NULL,
  CHECK (attending IS 'yes' OR (party IS NULL AND allergies IS NULL AND song IS NULL)),
  CHECK (allergies IS 'yes' OR details IS NULL)
) STRICT;
