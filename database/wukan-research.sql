CREATE TABLE IF NOT EXISTS wukan_projects (
  id uuid PRIMARY KEY,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wukan_revisions (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES wukan_projects(id) ON DELETE CASCADE,
  revision_number integer NOT NULL CHECK (revision_number > 0),
  parent_revision_id uuid REFERENCES wukan_revisions(id),
  change_number integer NOT NULL DEFAULT 1,
  payload jsonb NOT NULL,
  finalized_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, revision_number)
);
CREATE TABLE IF NOT EXISTS wukan_imports (
  package_id text PRIMARY KEY,
  external_project_id text NOT NULL,
  digest text NOT NULL,
  project_id uuid NOT NULL REFERENCES wukan_projects(id),
  revision_id uuid NOT NULL REFERENCES wukan_revisions(id),
  imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wukan_imports_external_project ON wukan_imports(external_project_id);
