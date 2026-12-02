import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';
import { catalogApi } from '../../api/catalog';
import { LoadError } from '../../components/ErrorAlert';
import { useRemote } from '../../hooks/useRemote';
import { useBreadcrumbs, useFollow } from '../../layout/ConsoleLayout';
import { catalogHref } from '../../layout/services';
import { useCatalogType } from '../catalog/useCatalogType';
import { countByState } from './instanceState';

/** Tipos contados no painel, na ordem do painel do EC2. */
const RESOURCES = [
  { type: 'instance', label: 'Instâncias (todos os estados)' },
  { type: 'key-pair', label: 'Pares de chaves' },
  { type: 'security-group', label: 'Grupos de segurança' },
  { type: 'vpc', label: 'VPCs' },
  { type: 'subnet', label: 'Sub-redes' },
  { type: 'launch-template', label: 'Modelos de execução' },
  { type: 'image', label: 'AMIs' },
] as const;

export function Ec2Dashboard() {
  useBreadcrumbs([
    { text: 'EC2', href: '/ec2/home' },
    { text: 'Painel', href: '/ec2/home' },
  ]);
  const navigate = useNavigate();
  const follow = useFollow();
  const { service } = useCatalogType('ec2', 'instance');
  const available = new Set(service?.types.map((t) => t.key));
  const types = RESOURCES.filter((r) => available.has(r.type));
  const counts = useRemote(
    async (signal) => {
      const lists = await Promise.all(types.map((r) => catalogApi.list('ec2', r.type, undefined, signal)));
      return Object.fromEntries(lists.map((l, i) => [types[i]!.type, l.rows]));
    },
    [types.map((t) => t.type).join(',')],
  );
  const instances = countByState((counts.data?.instance ?? []).map((r) => r.status?.label));
  const count = (value: number | undefined) => (counts.loading && !counts.data ? '…' : String(value ?? 0));

  return (
    <ContentLayout header={<Header variant="h1" description={service?.description}>Painel do EC2</Header>}>
      <SpaceBetween size="l">
        {service?.notes && (
          <Alert type="info" header="No emulador">
            {service.notes}
          </Alert>
        )}
        {counts.error ? <LoadError error={counts.error} onRetry={counts.reload} /> : null}
        <Container
          header={
            <Header variant="h2" description="Recursos do EC2 nesta região" actions={<Button iconName="refresh" ariaLabel="Atualizar" onClick={counts.reload} />}>
              Recursos
            </Header>
          }
        >
          <ColumnLayout columns={4} variant="text-grid">
            <div>
              <Box variant="awsui-key-label">Instâncias (em execução)</Box>
              <Link variant="awsui-value-large" href="/ec2/instances" onFollow={follow}>
                {count(instances.running)}
              </Link>
            </div>
            <div>
              <Box variant="awsui-key-label">Instâncias (interrompidas)</Box>
              <Link variant="awsui-value-large" href="/ec2/instances" onFollow={follow}>
                {count(instances.stopped)}
              </Link>
            </div>
            {types.map((r) => (
              <div key={r.type}>
                <Box variant="awsui-key-label">{r.label}</Box>
                <Link variant="awsui-value-large" href={catalogHref('ec2', r.type)} onFollow={follow}>
                  {count(counts.data?.[r.type]?.length)}
                </Link>
              </div>
            ))}
          </ColumnLayout>
        </Container>
        <Container header={<Header variant="h2">Executar instância</Header>}>
          <SpaceBetween size="m">
            <Box variant="p">Para começar, execute uma instância do EC2, um servidor virtual registrado no emulador.</Box>
            <Box>
              <Button variant="primary" onClick={() => navigate('/ec2/launch')}>
                Executar instância
              </Button>
            </Box>
          </SpaceBetween>
        </Container>
      </SpaceBetween>
    </ContentLayout>
  );
}
