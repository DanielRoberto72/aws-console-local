import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { catalogApi, type ResourceRow } from '../../api/catalog';
import { errorMessage } from '../../api/http';
import { CodeArea } from '../../components/CodeArea';
import { claimDate, decodeJwt } from './jwt';

interface AuthResult {
  ChallengeName?: string;
  AuthenticationResult?: { IdToken?: string; AccessToken?: string; RefreshToken?: string; ExpiresIn?: number; TokenType?: string };
}

const CHALLENGE_HINTS: Record<string, string> = {
  NEW_PASSWORD_REQUIRED: 'O usuário tem senha temporária. Abra o usuário na aba Usuários e use "Definir senha" para dar a ele uma senha permanente.',
};

function TokenView({ token }: { token: string }) {
  const decoded = decodeJwt(token);
  return (
    <SpaceBetween size="s">
      <CopyToClipboard variant="button" textToCopy={token} copyButtonText="Copiar token" copySuccessText="Copiado" copyErrorText="Falha ao copiar" />
      {decoded ? (
        <>
          <KeyValuePairs
            columns={3}
            items={[
              { label: 'Usuário (sub)', value: String(decoded.payload.sub ?? '-') },
              { label: 'Emitido em (iat)', value: claimDate(decoded.payload.iat) ?? '-' },
              { label: 'Expira em (exp)', value: claimDate(decoded.payload.exp) ?? '-' },
            ]}
          />
          <CodeArea value={JSON.stringify(decoded.payload, null, 2)} readOnly rows={14} ariaLabel="Claims do token" />
        </>
      ) : (
        <Box color="text-status-inactive">O token não é um JWT legível.</Box>
      )}
    </SpaceBetween>
  );
}

/** Login com usuário e senha (USER_PASSWORD_AUTH) e os tokens emitidos, decodificados. */
export function TestSignIn({ poolId, clients }: { poolId: string; clients: readonly ResourceRow[] }) {
  const passwordClients = clients.filter((c) => String(c.attrs.flows ?? '').includes('USER_PASSWORD_AUTH'));
  const [clientId, setClientId] = useState<string | null>(passwordClients[0]?.id ?? null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<AuthResult | null>(null);
  const [error, setError] = useState<string>();
  const selected = passwordClients.find((c) => c.id === clientId) ?? null;

  const signIn = async () => {
    if (!selected || !username || !password || running) return;
    setRunning(true);
    setError(undefined);
    setResult(null);
    try {
      const { result: response } = await catalogApi.action('cognito', 'client', 'InitiateAuth', selected.id, { username, password }, poolId);
      setResult(response.kind === 'json' ? (response.value as AuthResult) : null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  if (!passwordClients.length) {
    return (
      <Alert type="info" header="Nenhum cliente com login por senha">
        Crie um cliente de aplicativo com o fluxo ALLOW_USER_PASSWORD_AUTH na aba Clientes de aplicativo.
      </Alert>
    );
  }

  const tokens = result?.AuthenticationResult;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2" description="Faz o mesmo InitiateAuth que a sua app faria e mostra os tokens emitidos pelo emulador.">Testar login</Header>}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void signIn();
          }}
        >
          <Form
            errorText={error}
            actions={
              <Button variant="primary" loading={running} disabled={!selected || !username || !password}>
                Entrar
              </Button>
            }
          >
            <SpaceBetween size="m">
              <FormField label="Cliente de aplicativo">
                <Select
                  selectedOption={selected ? { value: selected.id, label: selected.name, description: selected.id } : null}
                  onChange={({ detail }) => setClientId(detail.selectedOption.value ?? null)}
                  options={passwordClients.map((c) => ({ value: c.id, label: c.name, description: c.id }))}
                  ariaLabel="Cliente de aplicativo"
                />
              </FormField>
              <FormField label="Nome de usuário">
                <Input value={username} onChange={({ detail }) => setUsername(detail.value)} autoComplete={false} ariaLabel="Nome de usuário" />
              </FormField>
              <FormField label="Senha">
                <Input type="password" value={password} onChange={({ detail }) => setPassword(detail.value)} autoComplete={false} ariaLabel="Senha" />
              </FormField>
            </SpaceBetween>
          </Form>
        </form>
      </Container>
      {result?.ChallengeName && (
        <Alert type="warning" header={`Desafio: ${result.ChallengeName}`}>
          {CHALLENGE_HINTS[result.ChallengeName] ?? 'O login pede uma etapa adicional que este teste não completa.'}
        </Alert>
      )}
      {tokens && (
        <Container header={<Header variant="h2" description={tokens.ExpiresIn ? `Válidos por ${tokens.ExpiresIn} segundos.` : undefined}>Tokens emitidos</Header>}>
          <Tabs
            tabs={[
              ...(tokens.IdToken ? [{ id: 'id', label: 'Token de ID', content: <TokenView token={tokens.IdToken} /> }] : []),
              ...(tokens.AccessToken ? [{ id: 'access', label: 'Token de acesso', content: <TokenView token={tokens.AccessToken} /> }] : []),
              ...(tokens.RefreshToken
                ? [
                    {
                      id: 'refresh',
                      label: 'Token de atualização',
                      content: (
                        <CopyToClipboard variant="button" textToCopy={tokens.RefreshToken} copyButtonText="Copiar token" copySuccessText="Copiado" copyErrorText="Falha ao copiar" />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </Container>
      )}
    </SpaceBetween>
  );
}
