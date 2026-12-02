import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Tabs from '@cloudscape-design/components/tabs';
import { useNavigate, useParams } from 'react-router-dom';
import { catalogApi } from '../../api/catalog';
import { CodeArea } from '../../components/CodeArea';
import { LoadError } from '../../components/ErrorAlert';
import { usePolling, useRemote } from '../../hooks/useRemote';
import { useBreadcrumbs } from '../../layout/ConsoleLayout';
import { formatAttribute } from '../catalog/fields';
import { connection, databaseStatus, ENGINE_NAMES, TRANSITIONS, type Connection } from './connection';
import { DatabaseActions } from './DatabaseActions';

const POLL_MS = 3_000;

const copy = (text: string, label: string) => (
  <CopyToClipboard variant="inline" textToCopy={text} copyButtonAriaLabel={`Copiar ${label}`} copySuccessText="Copiado" copyErrorText="Falha ao copiar" />
);

function ConnectionPanel({ title, description, value }: { title: string; description: string; value: Connection | null }) {
  return (
    <Container header={<Header variant="h2" description={description}>{title}</Header>}>
      {value ? (
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Host', value: copy(value.host, 'host') },
            { label: 'Porta', value: copy(value.port, 'porta') },
            { label: 'URL de conexão (sem a senha)', value: copy(value.url, 'URL de conexão') },
            { label: 'Linha de comando', value: copy(value.cli, 'linha de comando') },
          ]}
        />
      ) : (
        <Box color="text-status-inactive">Disponível quando o banco terminar de ser criado.</Box>
      )}
    </Container>
  );
}

export function DatabaseDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const detail = useRemote((signal) => catalogApi.detail('rds', 'db-instance', id, undefined, signal), [id]);
  const row = detail.data?.row;
  usePolling(detail.reload, POLL_MS, TRANSITIONS.includes(row?.status?.label ?? ''));
  useBreadcrumbs([
    { text: 'RDS', href: '/rds/databases' },
    { text: 'Bancos de dados', href: '/rds/databases' },
    { text: id, href: `/rds/databases/${encodeURIComponent(id)}` },
  ]);

  if (detail.error) return <LoadError error={detail.error} onRetry={detail.reload} />;
  if (!row) return <Spinner size="large" />;

  const status = databaseStatus(row.status?.label);
  const engine = String(row.attrs.engine ?? '');
  const input = {
    engine,
    username: String(row.attrs.username ?? 'admin1'),
    dbName: row.attrs.dbName ? String(row.attrs.dbName) : null,
    localEndpoint: row.attrs.localEndpoint ? String(row.attrs.localEndpoint) : null,
    composeEndpoint: row.attrs.endpoint ? String(row.attrs.endpoint) : null,
  };

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button iconName="refresh" ariaLabel="Atualizar" onClick={detail.reload} />
              <DatabaseActions database={row} onRebooted={detail.reload} onDeleted={() => navigate('/rds/databases')} />
            </SpaceBetween>
          }
        >
          {row.id}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Resumo</Header>}>
          <ColumnLayout columns={4} variant="text-grid">
            <KeyValuePairs items={[{ label: 'Identificador do banco de dados', value: row.id }]} />
            <KeyValuePairs items={[{ label: 'Status', value: <StatusIndicator type={status.tone}>{status.label}</StatusIndicator> }]} />
            <KeyValuePairs items={[{ label: 'Classe', value: formatAttribute(row.attrs.class) }]} />
            <KeyValuePairs items={[{ label: 'Mecanismo', value: `${ENGINE_NAMES[engine] ?? engine} ${formatAttribute(row.attrs.version)}` }]} />
          </ColumnLayout>
        </Container>
        <Tabs
          tabs={[
            {
              id: 'connectivity',
              label: 'Conectividade e segurança',
              content: (
                <SpaceBetween size="l">
                  <ConnectionPanel
                    title="Desta máquina"
                    description="Porta fixa repassada pelo console: não muda quando o emulador reinicia. Use nas suas apps e ferramentas locais."
                    value={connection(input, input.localEndpoint)}
                  />
                  <ConnectionPanel
                    title="De dentro do docker compose"
                    description="Host da rede do compose. A porta muda a cada reinício do emulador."
                    value={connection(input, input.composeEndpoint)}
                  />
                  <Alert type="info">
                    A senha é a informada na criação. Num ambiente importado sem segredos, ou criado fora do console, o banco volta com a senha padrão do console.
                  </Alert>
                </SpaceBetween>
              ),
            },
            {
              id: 'configuration',
              label: 'Configuração',
              content: (
                <Container header={<Header variant="h2">Configuração da instância</Header>}>
                  <KeyValuePairs
                    columns={3}
                    items={[
                      { label: 'Mecanismo', value: ENGINE_NAMES[engine] ?? engine },
                      { label: 'Versão do mecanismo', value: formatAttribute(row.attrs.version) },
                      { label: 'Classe da instância', value: formatAttribute(row.attrs.class) },
                      { label: 'Usuário principal', value: formatAttribute(row.attrs.username) },
                      { label: 'Nome do banco', value: formatAttribute(row.attrs.dbName) },
                      { label: 'Armazenamento alocado', value: row.attrs.storage ? `${String(row.attrs.storage)} GiB` : '-' },
                      { label: 'Criado em', value: formatAttribute(row.attrs.createdAt) },
                    ]}
                  />
                </Container>
              ),
            },
            {
              id: 'json',
              label: 'Resposta da API',
              content: <CodeArea value={JSON.stringify(detail.data?.details ?? null, null, 2)} readOnly rows={24} ariaLabel="Resposta do DescribeDBInstances" />,
            },
          ]}
        />
      </SpaceBetween>
    </ContentLayout>
  );
}
