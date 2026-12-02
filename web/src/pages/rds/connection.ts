import type { StatusTone } from '../../api/catalog';

const STATES: Record<string, { label: string; tone: StatusTone }> = {
  available: { label: 'Disponível', tone: 'success' },
  creating: { label: 'Criando', tone: 'in-progress' },
  rebooting: { label: 'Reinicializando', tone: 'in-progress' },
  modifying: { label: 'Modificando', tone: 'in-progress' },
  'backing-up': { label: 'Fazendo backup', tone: 'in-progress' },
  deleting: { label: 'Excluindo', tone: 'in-progress' },
  stopped: { label: 'Interrompido', tone: 'stopped' },
  failed: { label: 'Falhou', tone: 'error' },
};

export const TRANSITIONS = ['creating', 'rebooting', 'modifying', 'backing-up', 'deleting'];

export function databaseStatus(status: string | undefined): { label: string; tone: StatusTone } {
  return (status && STATES[status]) || { label: status ?? '-', tone: 'info' };
}

export const ENGINE_NAMES: Record<string, string> = { postgres: 'PostgreSQL', mysql: 'MySQL', mariadb: 'MariaDB' };

export interface ConnectionInput {
  engine: string;
  username: string;
  dbName: string | null;
  /** "localhost:4510", porta fixa repassada pelo console. */
  localEndpoint: string | null;
  /** "emulator:45123", na rede do compose; muda a cada reinício do emulador. */
  composeEndpoint: string | null;
}

export interface Connection {
  host: string;
  port: string;
  database: string;
  /** URL para bibliotecas e ORMs, sem a senha. */
  url: string;
  cli: string;
}

function split(endpoint: string): { host: string; port: string } {
  const index = endpoint.lastIndexOf(':');
  return index < 0 ? { host: endpoint, port: '' } : { host: endpoint.slice(0, index), port: endpoint.slice(index + 1) };
}

/** Dados de conexão a partir de um endpoint; null quando o endpoint ainda não existe. */
export function connection(input: ConnectionInput, endpoint: string | null): Connection | null {
  if (!endpoint) return null;
  const { host, port } = split(endpoint);
  const postgres = input.engine === 'postgres';
  const database = input.dbName ?? (postgres ? 'postgres' : '');
  const scheme = postgres ? 'postgresql' : input.engine === 'mariadb' ? 'mariadb' : 'mysql';
  // O cliente do MySQL trata "localhost" como socket local; 127.0.0.1 força TCP.
  const cliHost = !postgres && host === 'localhost' ? '127.0.0.1' : host;
  const cli = postgres
    ? `psql -h ${cliHost} -p ${port} -U ${input.username} -d ${database}`
    : `mysql -h ${cliHost} -P ${port} -u ${input.username} -p ${database}`.trim();
  return { host, port, database, url: `${scheme}://${input.username}@${host}:${port}/${database}`, cli };
}
