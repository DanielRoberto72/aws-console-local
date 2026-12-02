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
import { databaseStatus, ENGINE_NAMES, TRANSITIONS } from './connection';
import { DatabaseActions } from './DatabaseActions';

const POLL_MS = 3_000;

export const databaseHref = (id: string) => `/rds/databases/${encodeURIComponent(id)}`;

export function DatabasesPage() {
  useBreadcrumbs([
    { text: 'RDS', href: '/rds/databases' },
    { text: 'Bancos de dados', href: '/rds/databases' },
  ]);
  const navigate = useNavigate();
  const follow = useFollow();
  const { service } = useCatalogType('rds', 'db-instance');
  const rows = useRemote((signal) => catalogApi.list('rds', 'db-instance', undefined, signal), []);
  usePolling(rows.reload, POLL_MS, rows.data?.rows.some((r) => TRANSITIONS.includes(r.status?.label ?? '')) ?? false);

  const create = (
    <Button variant="primary" onClick={() => navigate('/rds/create')}>
      Criar banco de dados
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
        title="Bancos de dados"
        resourceName="bancos de dados"
        items={rows.data?.rows}
        loading={rows.loading}
        error={rows.error}
        onRetry={rows.reload}
        trackBy="id"
        defaultSortField="id"
        filteringPlaceholder="Filtrar bancos de dados"
        empty={<EmptyState title="Nenhum banco de dados" subtitle="Crie um PostgreSQL, MySQL ou MariaDB que roda de verdade no emulador." action={create} />}
        actions={([selected]) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button iconName="refresh" ariaLabel="Atualizar" onClick={rows.reload} />
            <DatabaseActions database={selected} onRebooted={rows.reload} onDeleted={rows.reload} />
            {create}
          </SpaceBetween>
        )}
        columns={[
          {
            id: 'id',
            header: 'Identificador do banco de dados',
            sortingField: 'id',
            cell: (r) => (
              <Link href={databaseHref(r.id)} onFollow={follow}>
                {r.id}
              </Link>
            ),
          },
          {
            id: 'status',
            header: 'Status',
            cell: (r) => {
              const status = databaseStatus(r.status?.label);
              return <StatusIndicator type={status.tone}>{status.label}</StatusIndicator>;
            },
          },
          { id: 'engine', header: 'Mecanismo', cell: (r) => ENGINE_NAMES[String(r.attrs.engine)] ?? formatAttribute(r.attrs.engine) },
          { id: 'version', header: 'Versão', cell: (r) => formatAttribute(r.attrs.version) },
          { id: 'class', header: 'Tamanho', cell: (r) => formatAttribute(r.attrs.class) },
          { id: 'local', header: 'Endpoint local', cell: (r) => formatAttribute(r.attrs.localEndpoint) },
        ]}
      />
    </SpaceBetween>
  );
}
