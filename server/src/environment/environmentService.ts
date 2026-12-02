import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyBaseLogger } from 'fastify';
import type { EmulatorProbe } from '../aws/emulatorProbe.js';
import { inTransaction, type Db } from '../db/pool.js';
import { BadRequestError, ConflictError, NotFoundError } from '../http/errors.js';
import type { SyncMonitor } from '../sync/syncMonitor.js';
import type { EmulatorControl } from './emulatorControl.js';
import {
  compressEnvironment,
  parseEnvironmentFile,
  readEnvironment,
  replaceEnvironment,
  summarizeEnvironment,
  type EnvironmentFile,
} from './environmentFile.js';
import { redactEnvironment, type SensitiveInputs } from './redaction.js';
import { SavedEnvironments, type SavedEnvironment, type SavedKind } from './savedEnvironments.js';

export interface LabTemplate {
  id: string;
  title: string;
  description: string;
  /** Quantidade de recursos por serviço. */
  resources: Record<string, number>;
  /** Criado no console a partir de um ambiente (os do repositório não podem ser excluídos). */
  custom: boolean;
}

export interface ExportedFile {
  file: Buffer;
  filename: string;
  contentType: string;
}

const TEMPLATE_ID = /^[a-z0-9-]+$/;
/** Modelos criados no console ficam no banco, com o ID prefixado para não colidir com os arquivos. */
const CUSTOM_TEMPLATE = /^meu-(\d+)$/;
const customTemplateId = (id: string) => `meu-${id}`;
/** Pontos criados antes de substituir o ambiente: os mais antigos são descartados. */
const AUTOMATIC_RESTORE_POINTS = 5;

const timestamp = (iso: string) => iso.slice(0, 19).replace(/[:T]/g, '-');
const gzipFile = (file: Buffer, filename: string): ExportedFile => ({ file, filename, contentType: 'application/gzip' });
/** Nome de arquivo a partir do título, sem acentos nem caracteres especiais. */
const slug = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'ambiente';

/**
 * Exporta, importa e reinicia o ambiente, e guarda pontos de restauração e modelos no banco.
 * Substituir o ambiente troca o banco e reinicia o emulador; a instância nova recebe o estado
 * do banco pela restauração de sempre. Antes de cada substituição, o console guarda um ponto
 * de restauração automático para que ela possa ser desfeita.
 */
export class EnvironmentService {
  private readonly saved: SavedEnvironments;

  constructor(
    private readonly db: Db,
    private readonly sync: SyncMonitor,
    private readonly probe: () => Promise<EmulatorProbe>,
    private readonly control: EmulatorControl,
    private readonly templatesDir: string,
    private readonly sensitive: SensitiveInputs,
    private readonly log: FastifyBaseLogger,
  ) {
    this.saved = new SavedEnvironments(db);
  }

  async status(): Promise<{ canReplace: boolean; reason: string | null }> {
    if (await this.control.canRestart()) return { canReplace: true, reason: null };
    return {
      canReplace: false,
      reason:
        'O console não consegue reiniciar o emulador: rode a stack pelo Docker Compose e, se a imagem do emulador é anterior a esta versão do console, reconstrua-a com docker compose up -d --build.',
    };
  }

  async export(options: { redacted: boolean }): Promise<ExportedFile> {
    const current = await this.snapshot();
    const environment = options.redacted ? redactEnvironment(current, this.sensitive) : current;
    const suffix = options.redacted ? '-sem-segredos' : '';
    return gzipFile(compressEnvironment(environment), `ambiente-${timestamp(environment.exportedAt)}${suffix}.json.gz`);
  }

  async import(content: Buffer, filename: string): Promise<void> {
    await this.replace(parseEnvironmentFile(content), `importar ${filename}`);
  }

  async reset(): Promise<void> {
    await this.replace(null, 'reiniciar o ambiente');
  }

  // Pontos de restauração

  restorePoints(): Promise<SavedEnvironment[]> {
    return this.saved.list('restore-point');
  }

  createRestorePoint(title: string): Promise<SavedEnvironment> {
    return this.saveRestorePoint(title, { automatic: false });
  }

  async restore(id: string): Promise<void> {
    const { entry, document } = await this.savedDocument('restore-point', id);
    await this.replace(parseEnvironmentFile(document), `restaurar "${entry.title}"`);
  }

  async deleteRestorePoint(id: string): Promise<void> {
    if (!(await this.saved.remove('restore-point', id))) throw new NotFoundError(`Ponto de restauração ${id} não encontrado.`);
  }

  async restorePointFile(id: string): Promise<ExportedFile> {
    const { entry, document } = await this.savedDocument('restore-point', id);
    return gzipFile(document, `${slug(entry.title)}-${timestamp(entry.createdAt)}.json.gz`);
  }

  // Modelos de laboratório

  async templates(): Promise<LabTemplate[]> {
    const files = (await readdir(this.templatesDir).catch(() => [] as string[])).filter((f) => f.endsWith('.json')).sort();
    const builtIn: LabTemplate[] = [];
    for (const file of files) {
      const id = file.replace(/\.json$/, '');
      const template = await this.builtInTemplate(id);
      builtIn.push({ id, title: template.title ?? id, description: template.description ?? '', resources: summarizeEnvironment(template), custom: false });
    }
    const custom = (await this.saved.list('template')).map((t) => ({
      id: customTemplateId(t.id),
      title: t.title,
      description: t.description,
      resources: t.resources,
      custom: true,
    }));
    return [...builtIn, ...custom];
  }

  /** Guarda o ambiente atual, sem segredos e senhas, como um modelo que pode ser carregado depois. */
  async saveTemplate(title: string, description: string): Promise<LabTemplate> {
    const environment = { ...redactEnvironment(await this.snapshot(), this.sensitive), title, description };
    const resources = summarizeEnvironment(environment);
    const entry = await this.saved.add('template', {
      title,
      description,
      automatic: false,
      emulatorVersion: environment.emulatorVersion,
      resources,
      document: compressEnvironment(environment),
    });
    return { id: customTemplateId(entry.id), title, description, resources, custom: true };
  }

  async loadTemplate(id: string): Promise<void> {
    await this.replace(await this.template(id), `carregar o modelo ${id}`);
  }

  async deleteTemplate(id: string): Promise<void> {
    const dbId = CUSTOM_TEMPLATE.exec(id)?.[1];
    if (!dbId) throw new BadRequestError('Só modelos criados no console podem ser excluídos; os do repositório ficam em server/templates.', 'BuiltInTemplate');
    if (!(await this.saved.remove('template', dbId))) throw new NotFoundError(`Modelo ${id} não encontrado.`);
  }

  /** Modelo em JSON legível, no formato dos arquivos de server/templates. */
  async templateFile(id: string): Promise<ExportedFile> {
    const template = await this.template(id);
    return { file: Buffer.from(`${JSON.stringify(template, null, 2)}\n`), filename: `${slug(template.title ?? id)}.json`, contentType: 'application/json' };
  }

  private async template(id: string): Promise<EnvironmentFile> {
    const dbId = CUSTOM_TEMPLATE.exec(id)?.[1];
    if (!dbId) return this.builtInTemplate(id);
    return parseEnvironmentFile((await this.savedDocument('template', dbId)).document);
  }

  private async builtInTemplate(id: string): Promise<EnvironmentFile> {
    if (!TEMPLATE_ID.test(id)) throw new NotFoundError(`Modelo ${id} não encontrado.`);
    const content = await readFile(join(this.templatesDir, `${id}.json`)).catch(() => null);
    if (!content) throw new NotFoundError(`Modelo ${id} não encontrado.`);
    return parseEnvironmentFile(content);
  }

  private async savedDocument(kind: SavedKind, id: string) {
    const found = await this.saved.document(kind, id);
    if (!found) throw new NotFoundError(`${kind === 'template' ? 'Modelo' : 'Ponto de restauração'} ${id} não encontrado.`);
    return found;
  }

  /** Estado atual, sincronizado antes para incluir alterações feitas fora do console (CLI, SDKs). */
  private async snapshot(): Promise<EnvironmentFile> {
    await this.sync.syncNow();
    const version = (await this.control.installedVersion())?.version ?? null;
    return this.sync.exclusive(() => readEnvironment(this.db, version));
  }

  private async saveRestorePoint(title: string, { automatic }: { automatic: boolean }): Promise<SavedEnvironment> {
    const environment = await this.snapshot();
    const entry = await this.saved.add('restore-point', {
      title,
      description: '',
      automatic,
      emulatorVersion: environment.emulatorVersion,
      resources: summarizeEnvironment(environment),
      document: compressEnvironment(environment),
    });
    if (automatic) await this.saved.pruneAutomatic(AUTOMATIC_RESTORE_POINTS);
    return entry;
  }

  private async replace(file: EnvironmentFile | null, action: string): Promise<void> {
    const status = await this.status();
    if (!status.canReplace) throw new ConflictError(status.reason!, 'EmulatorRestartUnavailable');
    const online = await this.probe();
    if (!online.online) throw new ConflictError(`O emulador está fora do ar (${online.reason}).`, 'EmulatorUnavailable');

    await this.saveRestorePoint(`Antes de ${action}`, { automatic: true });
    await this.sync.exclusive(async () => {
      const probe = await this.probe();
      if (!probe.online) throw new ConflictError(`O emulador está fora do ar (${probe.reason}).`, 'EmulatorUnavailable');
      // A instância atual é descartada na mesma transação: nenhum snapshot dela pode
      // sobrescrever o banco novo, e o próximo emulador é restaurado a partir dele.
      await inTransaction(this.db, async (tx) => {
        await replaceEnvironment(tx, file);
        await tx.query('UPDATE sync_state SET discarded_boot_id = $1, restart_requested_at = now(), last_error = NULL WHERE id = 1', [
          probe.bootId,
        ]);
      });
      await this.control.requestRestart();
    });
    this.log.info(`ambiente substituído (${action}); aguardando o emulador reiniciar`);
  }
}
