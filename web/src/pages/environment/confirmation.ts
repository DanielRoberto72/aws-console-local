import type { ReactNode } from 'react';

/** Substituição do ambiente pedida por uma seção da página, confirmada num modal. */
export interface ReplaceRequest {
  title: string;
  description: ReactNode;
  confirmationText: string;
  actionLabel: string;
  /** Texto da notificação de sucesso quando o emulador terminar de reiniciar. */
  done: string;
  run: () => Promise<unknown>;
}

export const REPLACE_WARNING =
  'Tudo o que existe hoje no emulador e no banco será substituído. O emulador reinicia e recebe o novo ambiente em alguns segundos. Antes disso, o console guarda um ponto de restauração automático do ambiente atual.';

export function resourcesText(resources: Record<string, number>, serviceName: (id: string) => string): string {
  const text = Object.entries(resources)
    .filter(([service]) => service !== 'iam')
    .map(([service, count]) => `${serviceName(service)} (${count})`)
    .join(', ');
  return text || 'Nenhum recurso';
}
