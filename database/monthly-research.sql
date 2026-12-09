CREATE TABLE IF NOT EXISTS monthly_research_runs (
 id uuid PRIMARY KEY, task_id uuid NOT NULL REFERENCES monthly_tasks(id) ON DELETE CASCADE,
 request_key text NOT NULL, request jsonb NOT NULL, dossier jsonb NOT NULL, summaries jsonb NOT NULL DEFAULT '[]',
 candidates jsonb NOT NULL DEFAULT '[]', drafts jsonb NOT NULL DEFAULT '[]', card_ids jsonb NOT NULL DEFAULT '[]',
 status text NOT NULL DEFAULT 'research', error text, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(task_id,request_key)
);
CREATE INDEX IF NOT EXISTS monthly_research_task_idx ON monthly_research_runs(task_id,created_at);
CREATE TABLE IF NOT EXISTS monthly_research_settings (id text PRIMARY KEY, settings jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS concept_research_events (
 id uuid PRIMARY KEY, concept_id uuid NOT NULL REFERENCES concept_cards(id) ON DELETE CASCADE,
 event jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS concept_research_event_idx ON concept_research_events(concept_id,created_at);

ALTER TABLE monthly_research_runs ADD COLUMN IF NOT EXISTS notes jsonb NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS monthly_research_submissions (id uuid PRIMARY KEY, task_id uuid NOT NULL REFERENCES monthly_tasks(id) ON DELETE CASCADE, digest text NOT NULL);

ALTER TABLE monthly_research_runs ADD COLUMN IF NOT EXISTS compared jsonb NOT NULL DEFAULT '[]';

ALTER TABLE monthly_research_runs ADD COLUMN IF NOT EXISTS generation_progress jsonb NOT NULL DEFAULT '{}';
ALTER TABLE monthly_research_runs ADD COLUMN IF NOT EXISTS accepted_count integer;
