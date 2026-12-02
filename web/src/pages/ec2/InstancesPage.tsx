import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useNavigate } from 'react-router-dom';
import { catalogApi, type ResourceRow } from '../../api/catalog';
import { ResourceTable } from '../../components/ResourceTable';
import { EmptyState } from '../../components/TableStates';
import { usePolling, useRemote } from '../../hooks/useRemote';
import { useBreadcrumbs, useFollow } from '../../layout/ConsoleLayout';
import { formatAttribute } from '../catalog/fields';
import { useCatalogType } from '../catalog/useCatalogType';
import { InstanceStateMenu } from './InstanceStateMenu';
import { instanceState } from './instanceState';

const POLL_MS = 3_000;
const TRANSITIONS = ['pending', 'stopping', 'shutting-down'];

export const instanceHref = (id: string) => `/ec2/instances/${encodeURIComponent(id)}`;

export function InstancesPage() {
  useBreadcrumbs([
    { text: 'EC2', href: '/ec2/home' },
    { text: 'Instâncias', href: '/ec2/instances' },
  ]);
  const navigate = useNavigate();
  const follow = useFollow();
  const { service } = useCatalogType('ec2', 'instance');
  const rows = useRemote((signal) => catalogApi.list('ec2', 'instance', undefined, signal), []);
  const changing = rows.data?.rows.some((r) => TRANSITIONS.includes(r.status?.label ?? '')) ?? false;
  usePolling(rows.reload, POLL_MS, changing);

  const launch = (
    <Button variant="primary" onClick={() => navigate('/ec2/launch')}>
      Executar instâncias
    </Button>
  );

  return (
    <SpaceBetween size="l">
      {service?.notes && (
        <Alert type="info" header="No emulador">
          {service.notes}
        </Alert>
      )}
      <ResourceTable<ResourceRow>
        title="Instâncias"
        resourceName="instâncias"
        items={rows.data?.rows}
        loading={rows.loading}
        error={rows.error}
        onRetry={rows.reload}
        trackBy="id"
        selectionType="multi"
        defaultSortField="name"
        filteringPlaceholder="Encontrar instância por atributo"
        empty={<EmptyState title="Nenhuma instância" subtitle="Você não tem instâncias nesta região." action={launch} />}
        actions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel="Atualizar" onClick={rows.reload} />
            <InstanceStateMenu instances={selected} onDone={rows.reload} />
            {launch}
          </SpaceBetween>
        )}
        columns={[
          {
            id: 'name',
            header: 'Nome',
            sortingField: 'name',
            cell: (r) => (
              <Link href={instanceHref(r.id)} onFollow={follow}>
                {r.name === r.id ? '-' : r.name}
              </Link>
            ),
          },
          {
            id: 'id',
            header: 'ID da instância',
            sortingField: 'id',
            cell: (r) => (
              <Link href={instanceHref(r.id)} onFollow={follow}>
                {r.id}
              </Link>
            ),
          },
          {
            id: 'state',
            header: 'Estado da instância',
            cell: (r) => {
              const state = instanceState(r.status?.label);
              return <StatusIndicator type={state.tone}>{state.label}</StatusIndicator>;
            },
          },
          { id: 'type', header: 'Tipo de instância', cell: (r) => formatAttribute(r.attrs.type) },
          { id: 'image', header: 'AMI', cell: (r) => formatAttribute(r.attrs.image) },
          { id: 'privateIp', header: 'IPv4 privado', cell: (r) => formatAttribute(r.attrs.privateIp) },
          { id: 'publicIp', header: 'IPv4 público', cell: (r) => formatAttribute(r.attrs.publicIp) },
          { id: 'launchedAt', header: 'Hora de execução', cell: (r) => formatAttribute(r.attrs.launchedAt) },
        ]}
      />
    </SpaceBetween>
  );
}
