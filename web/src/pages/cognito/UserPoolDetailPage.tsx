import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { catalogApi } from '../../api/catalog';
import { CodeArea } from '../../components/CodeArea';
import { DeleteModal } from '../../components/DeleteModal';
import { LoadError } from '../../components/ErrorAlert';
import { useRemote } from '../../hooks/useRemote';
import { useBreadcrumbs } from '../../layout/ConsoleLayout';
import { useNotifications } from '../../layout/notifications';
import { REGION } from '../../layout/services';
import { formatAttribute } from '../catalog/fields';
import { ResourceList } from '../catalog/ResourceList';
import { useCatalogType } from '../catalog/useCatalogType';
import { TestSignIn } from './TestSignIn';

/** Endpoint do emulador visto desta máquina (porta publicada pelo docker compose). */
const EMULATOR_ENDPOINT = 'https://127.0.0.1:9297';

interface PoolDetails {
  Arn?: string;
  MfaConfiguration?: string;
  AutoVerifiedAttributes?: string[];
  UsernameAttributes?: string[];
  Policies?: { PasswordPolicy?: { MinimumLength?: number; RequireUppercase?: boolean; RequireLowercase?: boolean; RequireNumbers?: boolean; RequireSymbols?: boolean } };
}

export function passwordPolicyText(policy: NonNullable<PoolDetails['Policies']>['PasswordPolicy']): string {
  if (!policy) return '-';
  const rules = [
    policy.RequireUppercase && 'maiúscula',
    policy.RequireLowercase && 'minúscula',
    policy.RequireNumbers && 'número',
    policy.RequireSymbols && 'símbolo',
  ].filter(Boolean);
  return `Mínimo de ${policy.MinimumLength ?? 8} caracteres${rules.length ? `; exige ${rules.join(', ')}` : ''}`;
}

export function UserPoolDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const notifications = useNotifications();
  const [deleting, setDeleting] = useState(false);
  const detail = useRemote((signal) => catalogApi.detail('cognito', 'user-pool', id, undefined, signal), [id]);
  const clients = useRemote((signal) => catalogApi.list('cognito', 'client', id, signal), [id]);
  const userType = useCatalogType('cognito', 'user').type;
  const clientType = useCatalogType('cognito', 'client').type;
  const row = detail.data?.row;
  useBreadcrumbs([
    { text: 'Cognito', href: '/cognito/user-pools' },
    { text: 'Grupos de usuários', href: '/cognito/user-pools' },
    { text: row?.name ?? id, href: `/cognito/user-pools/${encodeURIComponent(id)}` },
  ]);

  if (detail.error) return <LoadError error={detail.error} onRetry={detail.reload} />;
  if (!row) return <Spinner size="large" />;

  const details = (detail.data?.details ?? {}) as PoolDetails;
  const firstClient = clients.data?.rows[0]?.id ?? '<ID do cliente de aplicativo>';
  const env = [
    `AWS_REGION=${REGION}`,
    `AWS_ENDPOINT_URL=${EMULATOR_ENDPOINT}`,
    `COGNITO_USER_POOL_ID=${row.id}`,
    `COGNITO_CLIENT_ID=${firstClient}`,
  ].join('\n');

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description={row.id}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button iconName="refresh" ariaLabel="Atualizar" onClick={detail.reload} />
              <Button onClick={() => setDeleting(true)}>Excluir</Button>
            </SpaceBetween>
          }
        >
          {row.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Container header={<Header variant="h2">Informações do grupo de usuários</Header>}>
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'ID do grupo de usuários', value: row.id },
              { label: 'ARN', value: <span className="wrap-anywhere">{details.Arn ?? formatAttribute(row.attrs.arn)}</span> },
              { label: 'Número estimado de usuários', value: formatAttribute(row.attrs.users) },
              { label: 'Criado em', value: formatAttribute(row.attrs.createdAt) },
              { label: 'Política de senha', value: passwordPolicyText(details.Policies?.PasswordPolicy) },
              { label: 'MFA', value: details.MfaConfiguration ?? '-' },
              { label: 'Verificação automática', value: details.AutoVerifiedAttributes?.join(', ') || '-' },
            ]}
          />
        </Container>
        <Tabs
          // A aba de login usa a lista de clientes, que pode ter mudado na aba ao lado.
          onChange={({ detail }) => detail.activeTabId === 'sign-in' && clients.reload()}
          tabs={[
            {
              id: 'users',
              label: 'Usuários',
              content: userType ? <ResourceList service="cognito" type={userType} parentId={row.id} variant="container" /> : <Spinner />,
            },
            {
              id: 'clients',
              label: 'Clientes de aplicativo',
              content: clientType ? <ResourceList service="cognito" type={clientType} parentId={row.id} variant="container" /> : <Spinner />,
            },
            {
              id: 'sign-in',
              label: 'Testar login',
              content: clients.data ? <TestSignIn key={clients.data.rows.map((c) => c.id).join()} poolId={row.id} clients={clients.data.rows} /> : <Spinner />,
            },
            {
              id: 'integration',
              label: 'Integração',
              content: (
                <SpaceBetween size="l">
                  <Container header={<Header variant="h2" description="Variáveis para a sua app usar este grupo de usuários pelo SDK da AWS.">Configuração da app</Header>}>
                    <CodeArea value={env} readOnly rows={5} ariaLabel="Variáveis de ambiente" />
                  </Container>
                  <Alert type="warning">
                    O certificado do emulador muda a cada início: desative a verificação TLS no SDK ou confie no certificado. Os IDs do grupo e dos clientes mudam quando o emulador é restaurado.
                  </Alert>
                </SpaceBetween>
              ),
            },
            {
              id: 'json',
              label: 'Resposta da API',
              content: <CodeArea value={JSON.stringify(detail.data?.details ?? null, null, 2)} readOnly rows={24} ariaLabel="Resposta do DescribeUserPool" />,
            },
          ]}
        />
      </SpaceBetween>
      <DeleteModal
        visible={deleting}
        title={`Excluir ${row.name}`}
        description={
          <>
            O grupo de usuários <b>{row.name}</b>, os usuários e os clientes de aplicativo dele serão excluídos.
          </>
        }
        confirmationText="excluir"
        onConfirm={async () => {
          await catalogApi.remove('cognito', 'user-pool', row.id);
          notifications.success(`Grupo de usuários "${row.name}" excluído.`);
          navigate('/cognito/user-pools');
        }}
        onDismiss={() => setDeleting(false)}
      />
    </ContentLayout>
  );
}
