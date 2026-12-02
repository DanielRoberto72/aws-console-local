import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import type { ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { catalogApi, type ResourceRow } from '../../api/catalog';
import { CodeArea } from '../../components/CodeArea';
import { LoadError } from '../../components/ErrorAlert';
import { usePolling, useRemote } from '../../hooks/useRemote';
import { useBreadcrumbs, useFollow } from '../../layout/ConsoleLayout';
import { itemHref } from '../../layout/services';
import { formatAttribute } from '../catalog/fields';
import { InstanceStateMenu } from './InstanceStateMenu';
import { instanceState } from './instanceState';

const POLL_MS = 3_000;
const TRANSITIONS = ['pending', 'stopping', 'shutting-down'];

/** Partes da resposta do DescribeInstances mostradas nas abas. */
interface InstanceDetails {
  PrivateDnsName?: string;
  PublicDnsName?: string;
  Architecture?: string;
  Placement?: { AvailabilityZone?: string };
  Platform?: string;
  PlatformDetails?: string;
  NetworkInterfaces?: { NetworkInterfaceId?: string; MacAddress?: string }[];
}

interface IngressRule {
  group: ResourceRow;
  protocol: string;
  ports: string;
  source: string;
}

/** "tcp:22:0.0.0.0/0, all:*:10.0.0.0/8" (formato do catálogo) em linhas de regra. */
export function ingressRules(group: ResourceRow): IngressRule[] {
  const text = group.attrs.ingress ? String(group.attrs.ingress) : '';
  return text
    .split(', ')
    .filter(Boolean)
    .map((rule) => {
      const [protocol = '', ports = '', source = ''] = rule.split(':');
      return { group, protocol: protocol === 'all' ? 'Todos' : protocol.toUpperCase(), ports: ports === '*' ? 'Todas' : ports, source };
    });
}

export function InstanceDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const follow = useFollow();
  const detail = useRemote((signal) => catalogApi.detail('ec2', 'instance', id, undefined, signal), [id]);
  const groups = useRemote((signal) => catalogApi.list('ec2', 'security-group', undefined, signal), []);
  const row = detail.data?.row;
  usePolling(detail.reload, POLL_MS, TRANSITIONS.includes(row?.status?.label ?? ''));
  useBreadcrumbs([
    { text: 'EC2', href: '/ec2/home' },
    { text: 'Instâncias', href: '/ec2/instances' },
    { text: id, href: `/ec2/instances/${encodeURIComponent(id)}` },
  ]);

  if (detail.error) return <LoadError error={detail.error} onRetry={detail.reload} />;
  if (!row) return <Spinner size="large" />;

  const details = (detail.data?.details ?? {}) as InstanceDetails;
  const state = instanceState(row.status?.label);
  const groupIds = row.attrs.securityGroups ? String(row.attrs.securityGroups).split(', ') : [];
  const instanceGroups = (groups.data?.rows ?? []).filter((g) => groupIds.includes(g.id));
  const link = (type: string, value: unknown): ReactNode =>
    value ? (
      <Link href={itemHref('ec2', type, String(value))} onFollow={follow}>
        {String(value)}
      </Link>
    ) : (
      '-'
    );

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={row.name !== row.id ? row.id : undefined}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button iconName="refresh" ariaLabel="Atualizar" onClick={detail.reload} />
              <InstanceStateMenu
                instances={[row]}
                variant="primary"
                onDone={(action) => (action === 'terminate' ? navigate('/ec2/instances') : detail.reload())}
              />
            </SpaceBetween>
          }
        >
          Resumo da instância {row.name !== row.id ? `${row.id} (${row.name})` : row.id}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {row.managedBy && (
          <Alert type="info">
            Instância gerenciada por <b>{row.managedBy}</b>: ela é recriada por quem a gerencia.
          </Alert>
        )}
        <Container>
          <KeyValuePairs
            columns={4}
            items={[
              { label: 'ID da instância', value: row.id },
              { label: 'Estado da instância', value: <StatusIndicator type={state.tone}>{state.label}</StatusIndicator> },
              { label: 'Tipo de instância', value: formatAttribute(row.attrs.type) },
              { label: 'Endereço IPv4 privado', value: formatAttribute(row.attrs.privateIp) },
              { label: 'Endereço IPv4 público', value: formatAttribute(row.attrs.publicIp) },
              { label: 'DNS IPv4 privado', value: details.PrivateDnsName || '-' },
              { label: 'ID da VPC', value: link('vpc', row.attrs.vpc) },
              { label: 'ID da sub-rede', value: link('subnet', row.attrs.subnet) },
            ]}
          />
        </Container>
        <Tabs
          tabs={[
            {
              id: 'details',
              label: 'Detalhes',
              content: (
                <Container header={<Header variant="h2">Detalhes da instância</Header>}>
                  <KeyValuePairs
                    columns={3}
                    items={[
                      { label: 'ID da AMI', value: link('image', row.attrs.image) },
                      { label: 'Plataforma', value: details.PlatformDetails || details.Platform || '-' },
                      { label: 'Arquitetura', value: details.Architecture || '-' },
                      { label: 'Par de chaves atribuído na execução', value: link('key-pair', row.attrs.keyName) },
                      { label: 'Hora de execução', value: formatAttribute(row.attrs.launchedAt) },
                      { label: 'Zona de disponibilidade', value: details.Placement?.AvailabilityZone || '-' },
                    ]}
                  />
                </Container>
              ),
            },
            {
              id: 'security',
              label: 'Segurança',
              content: (
                <SpaceBetween size="l">
                  <Container header={<Header variant="h2">Detalhes de segurança</Header>}>
                    <KeyValuePairs
                      columns={1}
                      items={[
                        {
                          label: 'Grupos de segurança',
                          value: groupIds.length ? (
                            <SpaceBetween size="xxs">
                              {groupIds.map((g) => (
                                <span key={g}>
                                  {link('security-group', g)} {instanceGroups.find((ig) => ig.id === g)?.attrs.groupName ? `(${String(instanceGroups.find((ig) => ig.id === g)!.attrs.groupName)})` : ''}
                                </span>
                              ))}
                            </SpaceBetween>
                          ) : (
                            '-'
                          ),
                        },
                      ]}
                    />
                  </Container>
                  <Table
                    header={<Header variant="h2">Regras de entrada</Header>}
                    loading={groups.loading && !groups.data}
                    loadingText="Carregando regras"
                    items={instanceGroups.flatMap(ingressRules)}
                    columnDefinitions={[
                      { id: 'group', header: 'Grupo de segurança', cell: (r) => link('security-group', r.group.id) },
                      { id: 'protocol', header: 'Protocolo', cell: (r) => r.protocol },
                      { id: 'ports', header: 'Intervalo de portas', cell: (r) => r.ports },
                      { id: 'source', header: 'Origem', cell: (r) => r.source },
                    ]}
                    empty="Nenhuma regra de entrada."
                  />
                </SpaceBetween>
              ),
            },
            {
              id: 'network',
              label: 'Redes',
              content: (
                <Container header={<Header variant="h2">Detalhes de rede</Header>}>
                  <KeyValuePairs
                    columns={3}
                    items={[
                      { label: 'Endereço IPv4 público', value: formatAttribute(row.attrs.publicIp) },
                      { label: 'Endereços IPv4 privados', value: formatAttribute(row.attrs.privateIp) },
                      { label: 'DNS IPv4 público', value: details.PublicDnsName || '-' },
                      { label: 'ID da VPC', value: link('vpc', row.attrs.vpc) },
                      { label: 'ID da sub-rede', value: link('subnet', row.attrs.subnet) },
                      { label: 'Interfaces de rede', value: details.NetworkInterfaces?.map((n) => n.NetworkInterfaceId).filter(Boolean).join(', ') || '-' },
                    ]}
                  />
                </Container>
              ),
            },
            {
              id: 'json',
              label: 'Resposta da API',
              content: <CodeArea value={JSON.stringify(detail.data?.details ?? null, null, 2)} readOnly rows={24} ariaLabel="Resposta do DescribeInstances" />,
            },
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
