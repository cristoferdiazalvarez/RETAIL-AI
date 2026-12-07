CREATE TABLE IF NOT EXISTS workspaces (
  id uuid PRIMARY KEY,
  demo boolean NOT NULL,
  expires timestamptz,
  data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  email text PRIMARY KEY,
  password text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin','director','manager','employee')),
  workspace uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS sessions (
  token text PRIMARY KEY,
  workspace uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  role text NOT NULL,
  actor text NOT NULL,
  expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS workspace_expiry ON workspaces(expires);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
