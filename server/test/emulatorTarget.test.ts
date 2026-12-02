import { describe, expect, it } from 'vitest';
import { emulatorTarget } from '../src/catalog/context.js';

describe('requisição a endpoints abertos pelo emulador', () => {
  it('conecta no host do compose e mantém o Host original, que identifica a API', () => {
    const { url, host } = emulatorTarget('https://6o9xe5f0aw.execute-api.us-east-1.localhost:43137/pedidos?x=1', 'https://emulator:9297');
    expect(url.toString()).toBe('https://emulator:43137/pedidos?x=1');
    expect(host).toBe('6o9xe5f0aw.execute-api.us-east-1.localhost:43137');
  });

  it('endereços 127.0.0.1 também passam a apontar para o emulador, em HTTPS', () => {
    const { url, host } = emulatorTarget('http://127.0.0.1:45000/graphql', 'https://emulator:9297');
    expect(url.toString()).toBe('https://emulator:45000/graphql');
    expect(host).toBe('127.0.0.1:45000');
  });
});
