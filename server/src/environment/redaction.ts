import type { EnvironmentFile, EnvironmentRow } from './environmentFile.js';

/** Valor que substitui segredos e parâmetros SecureString num ambiente sem dados sensíveis. */
export const REDACTED_VALUE = 'removido-na-exportacao';

/**
 * Campos de criação sensíveis guardados pelo catálogo (ResourceType.preserve), por
 * "serviço/tipo". Sem eles, o recurso é recriado com o padrão do serviço (ex.: a senha
 * padrão do RDS ou uma senha temporária no Cognito).
 */
export type SensitiveInputs = ReadonlyMap<string, readonly string[]>;

type Data = Record<string, unknown>;

function redactResource(row: EnvironmentRow, sensitive: SensitiveInputs): EnvironmentRow {
  const data = row.data as Data;
  if (row.service === 'secretsmanager') return { ...row, data: { ...data, value: { kind: 'string', value: REDACTED_VALUE } } };
  if (row.service === 'ssm' && data.type === 'SecureString') return { ...row, data: { ...data, value: REDACTED_VALUE } };

  const fields = sensitive.get(`${String(row.service)}/${String(row.type)}`);
  const input = data.input as Data | undefined;
  if (!fields || !input) return row;
  return { ...row, data: { ...data, input: Object.fromEntries(Object.entries(input).filter(([key]) => !fields.includes(key))) } };
}

/**
 * Cópia do ambiente sem valores de segredos, parâmetros SecureString e senhas. Variáveis de
 * ambiente e código das funções ficam: são parte do comportamento e o console não sabe
 * distinguir o que nelas é sensível.
 */
export function redactEnvironment<T extends Pick<EnvironmentFile, 'tables'>>(file: T, sensitive: SensitiveInputs): T & { redacted: true } {
  const resources = (file.tables.stored_resources ?? []).map((row) => redactResource(row, sensitive));
  return { ...file, redacted: true, tables: { ...file.tables, stored_resources: resources } };
}
