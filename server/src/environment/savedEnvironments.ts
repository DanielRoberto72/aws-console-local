import type { Queryable } from '../db/pool.js';

export type SavedKind = 'restore-point' | 'template';

export interface SavedEnvironment {
  id: string;
  title: string;
  description: string;
  /** Criado pelo console antes de substituir o ambiente, e não pelo usuário. */
  automatic: boolean;
  createdAt: string;
  emulatorVersion: string | null;
  /** Quantidade de recursos por serviço. */
  resources: Record<string, number>;
  /** Tamanho do arquivo compactado, em bytes. */
  size: number;
}

export interface NewSavedEnvironment {
  title: string;
  description: string;
  automatic: boolean;
  emulatorVersion: string | null;
  resources: Record<string, number>;
  document: Buffer;
}

interface Row {
  id: string;
  title: string;
  description: string;
  automatic: boolean;
  created_at: Date;
  emulator_version: string | null;
  resources: Record<string, number>;
  size: number;
}

const COLUMNS = 'id::text, title, description, automatic, created_at, emulator_version, resources, octet_length(document) AS size';

const toSaved = (row: Row): SavedEnvironment => ({
  id: row.id,
  title: row.title,
  description: row.description,
  automatic: row.automatic,
  createdAt: row.created_at.toISOString(),
  emulatorVersion: row.emulator_version,
  resources: row.resources,
  size: Number(row.size),
});

/** IDs vêm da URL: aceita só inteiros, para não depender da conversão do Postgres. */
const validId = (id: string) => /^\d{1,18}$/.test(id);

/** Ambientes guardados no banco, separados por tipo (pontos de restauração e modelos). */
export class SavedEnvironments {
  constructor(private readonly db: Queryable) {}

  async list(kind: SavedKind): Promise<SavedEnvironment[]> {
    const { rows } = await this.db.query<Row>(`SELECT ${COLUMNS} FROM saved_environments WHERE kind = $1 ORDER BY created_at DESC, id DESC`, [kind]);
    return rows.map(toSaved);
  }

  async add(kind: SavedKind, entry: NewSavedEnvironment): Promise<SavedEnvironment> {
    const { rows } = await this.db.query<Row>(
      `INSERT INTO saved_environments (kind, title, description, automatic, emulator_version, resources, document)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
      [kind, entry.title, entry.description, entry.automatic, entry.emulatorVersion, JSON.stringify(entry.resources), entry.document],
    );
    return toSaved(rows[0]!);
  }

  async document(kind: SavedKind, id: string): Promise<{ entry: SavedEnvironment; document: Buffer } | null> {
    if (!validId(id)) return null;
    const { rows } = await this.db.query<Row & { document: Buffer }>(
      `SELECT ${COLUMNS}, document FROM saved_environments WHERE kind = $1 AND id = $2`,
      [kind, id],
    );
    return rows[0] ? { entry: toSaved(rows[0]), document: rows[0].document } : null;
  }

  async remove(kind: SavedKind, id: string): Promise<boolean> {
    if (!validId(id)) return false;
    const { rowCount } = await this.db.query('DELETE FROM saved_environments WHERE kind = $1 AND id = $2', [kind, id]);
    return (rowCount ?? 0) > 0;
  }

  /** Mantém só os "keep" pontos automáticos mais recentes; os criados pelo usuário ficam. */
  async pruneAutomatic(keep: number): Promise<void> {
    await this.db.query(
      `DELETE FROM saved_environments WHERE kind = 'restore-point' AND automatic AND id NOT IN (
         SELECT id FROM saved_environments WHERE kind = 'restore-point' AND automatic ORDER BY created_at DESC, id DESC LIMIT $1)`,
      [keep],
    );
  }
}
