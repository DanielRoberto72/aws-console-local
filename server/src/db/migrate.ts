import type { Db } from './pool.js';

/**
 * O banco é um espelho do estado do emulador (que só guarda tudo em memória).
 * Esquema pequeno e idempotente: aplicado a cada início da aplicação.
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS s3_buckets (
  name text PRIMARY KEY,
  created_at timestamptz
);

CREATE TABLE IF NOT EXISTS s3_objects (
  bucket text NOT NULL REFERENCES s3_buckets(name) ON DELETE CASCADE,
  key text NOT NULL,
  etag text NOT NULL,
  size bigint NOT NULL,
  content_type text,
  last_modified timestamptz,
  body bytea NOT NULL,
  PRIMARY KEY (bucket, key)
);

CREATE TABLE IF NOT EXISTS dynamodb_tables (
  name text PRIMARY KEY,
  create_input jsonb NOT NULL,
  items_hash text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS dynamodb_items (
  id bigserial PRIMARY KEY,
  table_name text NOT NULL REFERENCES dynamodb_tables(name) ON DELETE CASCADE,
  item jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS dynamodb_items_table_idx ON dynamodb_items(table_name);

CREATE TABLE IF NOT EXISTS sqs_queues (
  name text PRIMARY KEY,
  attributes jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS stored_resources (
  id bigserial PRIMARY KEY,
  service text NOT NULL,
  type text NOT NULL,
  name text NOT NULL,
  data jsonb NOT NULL,
  blob bytea,
  UNIQUE (service, type, name)
);

CREATE TABLE IF NOT EXISTS activity (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  service text NOT NULL,
  action text NOT NULL,
  target text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('success', 'failure')),
  message text
);

-- Porta fixa no host de cada endpoint repassado (bancos, caches): sobrevive aos reinícios.
CREATE TABLE IF NOT EXISTS port_forwards (
  key text PRIMARY KEY,
  local_port int NOT NULL UNIQUE,
  last_seen timestamptz NOT NULL DEFAULT now()
);

-- Notas de fidelidade publicadas com cada versão do emulador (scores.json.gz, como baixado).
CREATE TABLE IF NOT EXISTS emulator_scores (
  version text PRIMARY KEY,
  document bytea NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);

-- Ambientes guardados no próprio console: pontos de restauração e modelos criados pelo usuário.
-- Ficam fora das tabelas do ambiente, então sobrevivem a importar, reiniciar e restaurar.
CREATE TABLE IF NOT EXISTS saved_environments (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('restore-point', 'template')),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  automatic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  emulator_version text,
  resources jsonb NOT NULL,
  document bytea NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_state (
  id int PRIMARY KEY CHECK (id = 1),
  restored_boot_id text,
  last_restore_at timestamptz,
  last_snapshot_at timestamptz,
  last_error text
);
INSERT INTO sync_state (id) VALUES (1) ON CONFLICT DO NOTHING;
-- Instância do emulador descartada depois de o banco ser substituído (ver decideSyncAction).
ALTER TABLE sync_state ADD COLUMN IF NOT EXISTS discarded_boot_id text;
ALTER TABLE sync_state ADD COLUMN IF NOT EXISTS restart_requested_at timestamptz;
`;

export async function migrate(db: Db): Promise<void> {
  await db.query(SCHEMA);
}
