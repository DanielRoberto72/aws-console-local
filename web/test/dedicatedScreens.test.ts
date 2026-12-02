import { describe, expect, it } from 'vitest';
import type { ServiceMeta } from '../src/api/catalog';
import { catalogEntry, catalogHref, itemHref } from '../src/layout/services';
import { claimDate, decodeJwt } from '../src/pages/cognito/jwt';
import { passwordPolicyText } from '../src/pages/cognito/UserPoolDetailPage';
import { ingressRules } from '../src/pages/ec2/InstanceDetailPage';
import { allowedActions, countByState, instanceState } from '../src/pages/ec2/instanceState';
import { instanceCountError, instanceNames, wizardGroupName } from '../src/pages/ec2/launch';
import { connection, databaseStatus } from '../src/pages/rds/connection';
import { resourcesText } from '../src/pages/environment/confirmation';

const base64url = (value: unknown) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

describe('rotas das telas próprias', () => {
  it('leva os tipos com tela própria às rotas dedicadas e mantém os demais no catálogo', () => {
    expect(catalogHref('ec2', 'instance')).toBe('/ec2/instances');
    expect(itemHref('ec2', 'instance', 'i-1')).toBe('/ec2/instances/i-1');
    expect(itemHref('cognito', 'user-pool', 'us-east-1_ab')).toBe('/cognito/user-pools/us-east-1_ab');
    expect(catalogHref('ec2', 'vpc')).toBe('/c/ec2/vpc');
    expect(itemHref('cognito', 'user', 'ana', 'us-east-1_ab')).toBe('/c/cognito/user/item?id=ana&parent=us-east-1_ab');
  });

  it('a navegação do EC2 começa pelo painel e reconhece as duas rotas', () => {
    const type = (key: string, parent?: string) => ({ key, label: key, parent, hidden: false }) as ServiceMeta['types'][number];
    const ec2 = { id: 'ec2', name: 'EC2', description: '', category: 'Computação', types: [type('instance'), type('vpc')], tools: [] } as ServiceMeta;
    const entry = catalogEntry(ec2);
    expect(entry.links.map((l) => l.href)).toEqual(['/ec2/home', '/ec2/instances', '/c/ec2/vpc']);
    expect(entry.basePaths).toEqual(['/c/ec2/', '/ec2/']);
    const sqs = catalogEntry({ ...ec2, id: 'kinesis', types: [type('stream')] });
    expect(sqs.basePaths).toEqual(['/c/kinesis/']);
  });
});

describe('estado das instâncias do EC2', () => {
  it('traduz o estado e libera só as ações válidas para todas as selecionadas', () => {
    expect(instanceState('running')).toEqual({ label: 'Executando', tone: 'success' });
    expect(instanceState('desconhecido').label).toBe('desconhecido');
    expect([...allowedActions(['running'])].sort()).toEqual(['RebootInstances', 'StopInstances', 'terminate']);
    expect([...allowedActions(['stopped'])].sort()).toEqual(['StartInstances', 'terminate']);
    expect([...allowedActions(['running', 'stopped'])]).toEqual(['terminate']);
    expect(allowedActions([]).size).toBe(0);
    expect(countByState(['running', 'running', 'stopped', 'pending'])).toEqual({ running: 2, stopped: 1, other: 1 });
  });

  it('assistente de execução: quantidade, nomes e grupo de segurança', () => {
    expect(instanceCountError('1')).toBeNull();
    expect(instanceCountError('0')).toMatch(/De 1 a 10/);
    expect(instanceCountError('2.5')).toMatch(/inteiro/);
    expect(instanceNames('web', 3)).toEqual(['web', 'web-2', 'web-3']);
    expect(instanceNames(' ', 2)).toEqual([undefined, undefined]);
    expect(wizardGroupName(['default', 'launch-wizard-1', 'launch-wizard-3'])).toBe('launch-wizard-2');
  });

  it('lê as regras de entrada no formato do catálogo', () => {
    const group = { id: 'sg-1', name: 'web', attrs: { ingress: 'tcp:22:0.0.0.0/0, all:*:10.0.0.0/8' } };
    expect(ingressRules(group).map(({ protocol, ports, source }) => [protocol, ports, source])).toEqual([
      ['TCP', '22', '0.0.0.0/0'],
      ['Todos', 'Todas', '10.0.0.0/8'],
    ]);
    expect(ingressRules({ ...group, attrs: { ingress: null } })).toEqual([]);
  });
});

describe('conexão com o RDS', () => {
  const input = { engine: 'postgres', username: 'admin1', dbName: null, localEndpoint: 'localhost:4510', composeEndpoint: 'emulator:45123' };

  it('monta URL e linha de comando sem a senha', () => {
    expect(connection(input, input.localEndpoint)).toEqual({
      host: 'localhost',
      port: '4510',
      database: 'postgres',
      url: 'postgresql://admin1@localhost:4510/postgres',
      cli: 'psql -h localhost -p 4510 -U admin1 -d postgres',
    });
    const mysql = connection({ ...input, engine: 'mysql', dbName: 'loja' }, 'localhost:4511')!;
    expect(mysql.cli).toBe('mysql -h 127.0.0.1 -P 4511 -u admin1 -p loja');
    expect(mysql.url).toBe('mysql://admin1@localhost:4511/loja');
    expect(connection(input, null)).toBeNull();
  });

  it('traduz o status', () => {
    expect(databaseStatus('available').label).toBe('Disponível');
    expect(databaseStatus('creating').tone).toBe('in-progress');
  });
});

describe('Cognito', () => {
  it('decodifica o JWT sem verificar a assinatura', () => {
    const token = `${base64url({ alg: 'RS256' })}.${base64url({ sub: 'u-1', exp: 1_800_000_000, nome: 'Conceição' })}.assinatura`;
    expect(decodeJwt(token)).toEqual({ header: { alg: 'RS256' }, payload: { sub: 'u-1', exp: 1_800_000_000, nome: 'Conceição' } });
    expect(decodeJwt('não.é.jwt')).toBeNull();
    expect(decodeJwt('abc')).toBeNull();
    expect(claimDate('x')).toBeNull();
  });

  it('descreve a política de senha', () => {
    expect(passwordPolicyText({ MinimumLength: 12, RequireNumbers: true, RequireSymbols: true })).toBe('Mínimo de 12 caracteres; exige número, símbolo');
    expect(passwordPolicyText(undefined)).toBe('-');
  });
});

describe('ambiente', () => {
  it('resume os recursos sem o IAM', () => {
    expect(resourcesText({ sqs: 2, iam: 4 }, (id) => id.toUpperCase())).toBe('SQS (2)');
    expect(resourcesText({}, (id) => id)).toBe('Nenhum recurso');
  });
});
