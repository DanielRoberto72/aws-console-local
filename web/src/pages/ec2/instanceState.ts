import type { StatusTone } from '../../api/catalog';

/** Estados de instância do EC2, com o texto do console em português. */
const STATES: Record<string, { label: string; tone: StatusTone }> = {
  pending: { label: 'Pendente', tone: 'pending' },
  running: { label: 'Executando', tone: 'success' },
  stopping: { label: 'Interrompendo', tone: 'in-progress' },
  stopped: { label: 'Interrompida', tone: 'stopped' },
  'shutting-down': { label: 'Encerrando', tone: 'in-progress' },
  terminated: { label: 'Encerrada', tone: 'stopped' },
};

export function instanceState(state: string | undefined): { label: string; tone: StatusTone } {
  return (state && STATES[state]) || { label: state ?? '-', tone: 'info' };
}

export type InstanceAction = 'StartInstances' | 'StopInstances' | 'RebootInstances' | 'terminate';

export const ACTION_LABELS: Record<InstanceAction, string> = {
  StartInstances: 'Iniciar instância',
  StopInstances: 'Interromper instância',
  RebootInstances: 'Reinicializar instância',
  terminate: 'Encerrar (excluir) instância',
};

/** Ações permitidas para um conjunto de instâncias, como no menu "Estado da instância". */
export function allowedActions(states: readonly (string | undefined)[]): Set<InstanceAction> {
  const allowed = new Set<InstanceAction>();
  if (!states.length) return allowed;
  const all = (wanted: string[]) => states.every((s) => s !== undefined && wanted.includes(s));
  if (all(['stopped'])) allowed.add('StartInstances');
  if (all(['running', 'pending'])) allowed.add('StopInstances');
  if (all(['running'])) allowed.add('RebootInstances');
  if (all(['running', 'pending', 'stopped', 'stopping'])) allowed.add('terminate');
  return allowed;
}

export interface InstanceCounts {
  running: number;
  stopped: number;
  other: number;
}

export function countByState(states: readonly (string | undefined)[]): InstanceCounts {
  const counts: InstanceCounts = { running: 0, stopped: 0, other: 0 };
  for (const state of states) {
    if (state === 'running') counts.running++;
    else if (state === 'stopped') counts.stopped++;
    else counts.other++;
  }
  return counts;
}
