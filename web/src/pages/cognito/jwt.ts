/** Cabeçalho e claims de um JWT, sem verificar a assinatura (só para exibição). */
export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
}

function decodePart(part: string): Record<string, unknown> {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('parte do JWT não é um objeto');
  return value as Record<string, unknown>;
}

export function decodeJwt(token: string): DecodedJwt | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return { header: decodePart(parts[0]!), payload: decodePart(parts[1]!) };
  } catch {
    return null;
  }
}

/** Claims de data (exp, iat, auth_time) em texto legível. */
export function claimDate(value: unknown): string | null {
  return typeof value === 'number' ? new Date(value * 1000).toLocaleString('pt-BR') : null;
}
