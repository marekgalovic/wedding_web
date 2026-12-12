ALTER TABLE invitations
  ADD COLUMN allows_plus_one INTEGER NOT NULL DEFAULT 1 CHECK (allows_plus_one IN (0, 1));
