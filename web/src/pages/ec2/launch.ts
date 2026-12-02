/** Regras do assistente "Executar instância" que não dependem da tela. */

export type QuickRule = 'ssh' | 'https' | 'http';

export const QUICK_RULES: Record<QuickRule, { label: string; rule: string }> = {
  ssh: { label: 'Permitir tráfego SSH (porta 22) de qualquer lugar', rule: 'tcp:22:0.0.0.0/0' },
  https: { label: 'Permitir tráfego HTTPS (porta 443) da Internet', rule: 'tcp:443:0.0.0.0/0' },
  http: { label: 'Permitir tráfego HTTP (porta 80) da Internet', rule: 'tcp:80:0.0.0.0/0' },
};

export const MAX_INSTANCES = 10;

export function instanceCountError(text: string): string | null {
  if (!/^\d+$/.test(text.trim())) return 'Informe um número inteiro.';
  const n = Number(text);
  if (n < 1 || n > MAX_INSTANCES) return `De 1 a ${MAX_INSTANCES} instâncias.`;
  return null;
}

/**
 * Nome do grupo de segurança criado pelo assistente, como o "launch-wizard-N" do console:
 * o primeiro número livre entre os grupos existentes.
 */
export function wizardGroupName(existing: readonly string[]): string {
  const taken = new Set(existing);
  for (let n = 1; ; n++) {
    const name = `launch-wizard-${n}`;
    if (!taken.has(name)) return name;
  }
}

/** Nome de cada instância quando várias são executadas juntas: "web", "web-2", "web-3". */
export function instanceNames(base: string, count: number): (string | undefined)[] {
  const name = base.trim();
  return Array.from({ length: count }, (_, i) => (name ? (i === 0 ? name : `${name}-${i + 1}`) : undefined));
}
