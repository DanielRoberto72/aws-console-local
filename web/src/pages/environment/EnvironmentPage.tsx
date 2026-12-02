import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FileUpload from '@cloudscape-design/components/file-upload';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useEffect, useState } from 'react';
import { environmentApi, exportUrl } from '../../api/environment';
import { overviewApi } from '../../api/overview';
import { DeleteModal } from '../../components/DeleteModal';
import { LoadError } from '../../components/ErrorAlert';
import { usePolling, useRemote } from '../../hooks/useRemote';
import { useBreadcrumbs } from '../../layout/ConsoleLayout';
import { useNotifications } from '../../layout/notifications';
import { REPLACE_WARNING, type ReplaceRequest } from './confirmation';
import { LabTemplates } from './LabTemplates';
import { replacementProgress, type Replacement } from './replacement';
import { RestorePoints } from './RestorePoints';

const POLL_MS = 2_000;

/** Exportar, importar, guardar, carregar modelos e reiniciar o ambiente inteiro do emulador. */
export function EnvironmentPage() {
  useBreadcrumbs([
    { text: 'Console', href: '/' },
    { text: 'Ambiente', href: '/environment' },
  ]);
  const notifications = useNotifications();
  const status = useRemote((signal) => environmentApi.status(signal), []);
  const templates = useRemote((signal) => environmentApi.templates(signal), []);
  const points = useRemote((signal) => environmentApi.restorePoints(signal), []);
  const sync = useRemote((signal) => overviewApi.status(signal), []);
  const [file, setFile] = useState<File[]>([]);
  const [confirmation, setConfirmation] = useState<ReplaceRequest | null>(null);
  const [replacement, setReplacement] = useState<Replacement | null>(null);

  const progress = replacement && sync.data ? replacementProgress(replacement, sync.data) : null;
  usePolling(sync.reload, POLL_MS, replacement !== null);
  useEffect(() => {
    if (progress !== 'done' || !replacement) return;
    notifications.success(replacement.done);
    setReplacement(null);
  }, [progress, replacement, notifications]);

  const canReplace = status.data?.canReplace ?? false;
  const busy = replacement !== null;

  const runConfirmed = async () => {
    if (!confirmation) return;
    const previousRestoreAt = (await overviewApi.status()).lastRestoreAt;
    await confirmation.run();
    setReplacement({ previousRestoreAt, done: confirmation.done });
    setFile([]);
    sync.reload();
    // A troca guardou um ponto automático do ambiente anterior.
    points.reload();
  };

  const importFile = file[0];

  return (
    <ContentLayout
      header={
        <Header variant="h1" description="Guarde o ambiente num arquivo ou no banco, compartilhe, comece de um modelo pronto ou volte ao zero.">
          Ambiente
        </Header>
      }
    >
      <SpaceBetween size="l">
        {status.error ? <LoadError error={status.error} onRetry={status.reload} /> : null}
        {status.data && !canReplace && (
          <Alert type="warning" header="Importar, restaurar, carregar modelos e reiniciar estão indisponíveis">
            {status.data.reason}
          </Alert>
        )}
        {replacement && (
          <Alert type="info" header="Trocando o ambiente">
            <StatusIndicator type="in-progress">
              {progress === 'restoring' ? 'Recriando os recursos no emulador' : 'Reiniciando o emulador'}
            </StatusIndicator>
          </Alert>
        )}

        <Container
          header={
            <Header
              variant="h2"
              description="Arquivo .json.gz com tudo o que o console guarda: recursos, código das funções, objetos do S3 e itens do DynamoDB."
              actions={
                <SpaceBetween direction="horizontal" size="xs">
                  <Button iconName="download" href={exportUrl({ redacted: true })} download>
                    Exportar sem segredos
                  </Button>
                  <Button variant="primary" iconName="download" href={exportUrl({ redacted: false })} download>
                    Exportar ambiente
                  </Button>
                </SpaceBetween>
              }
            >
              Exportar
            </Header>
          }
        >
          <SpaceBetween size="xs">
            <Box variant="p">
              <b>Exportar ambiente</b> inclui valores de segredos, parâmetros e senhas guardados pelo console. Compartilhe só com quem pode vê-los.
            </Box>
            <Box variant="p">
              <b>Exportar sem segredos</b> troca os valores do Secrets Manager e dos parâmetros SecureString por um texto fixo e remove as senhas
              de bancos e usuários, que voltam com o padrão do serviço. Variáveis de ambiente e código das funções Lambda continuam no arquivo.
            </Box>
          </SpaceBetween>
        </Container>

        <Container header={<Header variant="h2" description="Substitui o ambiente atual pelo de um arquivo exportado por este console.">Importar</Header>}>
          <SpaceBetween size="m">
            <FormField label="Arquivo de ambiente" constraintText="Arquivo .json.gz ou .json, até 200 MB.">
              <FileUpload
                value={file}
                onChange={({ detail }) => setFile(detail.value)}
                accept=".gz,.json,application/gzip,application/json"
                showFileSize
                i18nStrings={{
                  uploadButtonText: () => 'Escolher arquivo',
                  dropzoneText: () => 'Solte o arquivo aqui',
                  removeFileAriaLabel: () => 'Remover arquivo',
                  errorIconAriaLabel: 'Erro',
                  warningIconAriaLabel: 'Aviso',
                }}
              />
            </FormField>
            <Button
              disabled={!importFile || !canReplace || busy}
              onClick={() =>
                importFile &&
                setConfirmation({
                  title: 'Importar ambiente',
                  description: (
                    <>
                      Importar <b>{importFile.name}</b>? {REPLACE_WARNING}
                    </>
                  ),
                  confirmationText: 'importar',
                  actionLabel: 'Importar',
                  done: `Ambiente importado de ${importFile.name}.`,
                  run: () => environmentApi.import(importFile),
                })
              }
            >
              Importar
            </Button>
          </SpaceBetween>
        </Container>

        <RestorePoints points={points} canReplace={canReplace} busy={busy} onReplace={setConfirmation} />

        <LabTemplates templates={templates} canReplace={canReplace} busy={busy} onReplace={setConfirmation} />

        <Container header={<Header variant="h2" description="Apaga todos os recursos do emulador e tudo o que o console guardou deles.">Reiniciar o ambiente</Header>}>
          <SpaceBetween size="m">
            <Box variant="p">O console guarda um ponto de restauração automático antes, para você poder voltar.</Box>
            <Button
              disabled={!canReplace || busy}
              onClick={() =>
                setConfirmation({
                  title: 'Reiniciar o ambiente',
                  description: <>Começar do zero? {REPLACE_WARNING}</>,
                  confirmationText: 'reiniciar',
                  actionLabel: 'Reiniciar ambiente',
                  done: 'Ambiente reiniciado. O emulador está vazio.',
                  run: () => environmentApi.reset(),
                })
              }
            >
              Reiniciar ambiente
            </Button>
          </SpaceBetween>
        </Container>
      </SpaceBetween>

      <DeleteModal
        visible={confirmation !== null}
        title={confirmation?.title ?? ''}
        description={confirmation?.description}
        confirmationText={confirmation?.confirmationText ?? ''}
        actionLabel={confirmation?.actionLabel}
        onConfirm={runConfirmed}
        onDismiss={() => setConfirmation(null)}
      />
    </ContentLayout>
  );
}
