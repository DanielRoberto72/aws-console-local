import { describe, expect, it } from 'vitest';
import { REDACTED_VALUE, redactEnvironment } from '../src/environment/redaction.js';

const sensitive = new Map([['rds/db-instance', ['password']]]);

describe('ambiente sem segredos', () => {
  const tables = {
    s3_buckets: [{ name: 'fotos', created_at: null }],
    stored_resources: [
      { service: 'secretsmanager', type: 'secret', name: 'api', data: { description: 'chave', value: { kind: 'string', value: 'abc' } }, blob: null },
      { service: 'ssm', type: 'parameter', name: '/db/senha', data: { name: '/db/senha', type: 'SecureString', value: 'xyz' }, blob: null },
      { service: 'ssm', type: 'parameter', name: '/app/url', data: { name: '/app/url', type: 'String', value: 'http://a' }, blob: null },
      { service: 'rds', type: 'db-instance', name: 'pedidos', data: { id: 'pedidos', input: { id: 'pedidos', engine: 'postgres', password: 'segredo123' } }, blob: null },
      { service: 'sns', type: 'topic', name: 'pedidos', data: { fifo: false }, blob: null },
    ],
  };

  it('troca valores de segredos e SecureString e remove senhas guardadas pelo catálogo', () => {
    const redacted = redactEnvironment({ tables }, sensitive);
    const [secret, secure, plain, db, topic] = redacted.tables.stored_resources!.map((r) => r.data);

    expect(redacted.redacted).toBe(true);
    expect(secret).toEqual({ description: 'chave', value: { kind: 'string', value: REDACTED_VALUE } });
    expect(secure).toMatchObject({ type: 'SecureString', value: REDACTED_VALUE });
    expect(plain).toMatchObject({ value: 'http://a' });
    expect(db).toEqual({ id: 'pedidos', input: { id: 'pedidos', engine: 'postgres' } });
    expect(topic).toEqual({ fifo: false });
    expect(redacted.tables.s3_buckets).toBe(tables.s3_buckets);
  });

  it('não altera o ambiente original', () => {
    const before = JSON.stringify(tables);
    redactEnvironment({ tables }, sensitive);
    expect(JSON.stringify(tables)).toBe(before);
  });
});
