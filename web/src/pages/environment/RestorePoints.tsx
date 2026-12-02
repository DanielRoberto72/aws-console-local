import Badge from '@cloudscape-design/components/badge';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { environmentApi, restorePointDownloadUrl, type RestorePoint } from '../../api/environment';
import { DeleteModal } from '../../components/DeleteModal';
import { FormModal } from '../../components/FormModal';
import { ResourceTable } from '../../components/ResourceTable';
import { EmptyState } from '../../components/TableStates';
import { formatBytes, formatDate } from '../../components/format';
import type { Remote } from '../../hooks/useRemote';
import { useNotifications } from '../../layout/notifications';
import { useServiceDirectory } from '../../layout/serviceDirectory';
import { REPLACE_WARNING, resourcesText, type ReplaceRequest } from './confirmation';

interface RestorePointsProps {
  points: Remote<{ restorePoints: RestorePoint[] }>;
  canReplace: boolean;
  busy: boolean;
  onReplace: (request: ReplaceRequest) => void;
}

const MAX_TITLE = 120;

/** Ambientes guardados no banco do console, para voltar a eles sem baixar arquivo. */
export function RestorePoints({ points, canReplace, busy, onReplace }: RestorePointsProps) {
  const notifications = useNotifications();
  const { serviceName } = useServiceDirectory();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [deleting, setDeleting] = useState<RestorePoint | null>(null);

  const titleError = title.length > MAX_TITLE ? `Até ${MAX_TITLE} caracteres.` : undefined;

  const restore = (point: RestorePoint) =>
    onReplace({
      title: 'Restaurar ponto',
      description: (
        <>
          Voltar ao ponto <b>{point.title}</b>, de {formatDate(point.createdAt)}? {REPLACE_WARNING}
        </>
      ),
      confirmationText: 'restaurar',
      actionLabel: 'Restaurar',
      done: `Ambiente restaurado para "${point.title}".`,
      run: () => environmentApi.restore(point.id),
    });

  return (
    <>
      <ResourceTable<RestorePoint>
        title="Pontos de restauração"
        description="Cópias do ambiente guardadas no banco do console. Sobrevivem a importar, reiniciar e carregar modelos. O console cria uma automaticamente antes de cada troca e guarda as 5 mais recentes."
        resourceName="pontos de restauração"
        variant="container"
        items={points.data?.restorePoints}
        loading={points.loading}
        error={points.error}
        onRetry={points.reload}
        trackBy="id"
        columns={[
          {
            id: 'title',
            header: 'Nome',
            cell: (p) => (
              <SpaceBetween direction="horizontal" size="xs">
                <span>{p.title}</span>
                {p.automatic && <Badge>Automático</Badge>}
              </SpaceBetween>
            ),
            sortingField: 'title',
          },
          { id: 'createdAt', header: 'Criado em', cell: (p) => formatDate(p.createdAt), sortingField: 'createdAt' },
          { id: 'resources', header: 'Recursos', cell: (p) => resourcesText(p.resources, serviceName) },
          { id: 'size', header: 'Tamanho', cell: (p) => formatBytes(p.size), sortingField: 'size' },
          { id: 'version', header: 'Emulador', cell: (p) => p.emulatorVersion ?? '-' },
        ]}
        empty={<EmptyState title="Nenhum ponto de restauração" subtitle="Crie um para poder voltar ao ambiente atual depois." />}
        actions={(selected) => {
          const point = selected[0];
          return (
            <SpaceBetween direction="horizontal" size="xs">
              <Button iconName="refresh" ariaLabel="Atualizar pontos de restauração" onClick={points.reload} />
              <Button disabled={!point} onClick={() => point && setDeleting(point)}>
                Excluir
              </Button>
              <Button disabled={!point} iconName="download" href={point ? restorePointDownloadUrl(point.id) : undefined} download>
                Baixar
              </Button>
              <Button disabled={!point || !canReplace || busy} onClick={() => point && restore(point)}>
                Restaurar
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => setCreating(true)}>
                Criar ponto de restauração
              </Button>
            </SpaceBetween>
          );
        }}
      />

      <FormModal
        visible={creating}
        title="Criar ponto de restauração"
        submitLabel="Criar"
        canSubmit={title.trim().length > 0 && !titleError}
        onSubmit={async () => {
          const point = await environmentApi.createRestorePoint(title.trim());
          notifications.success(`Ponto de restauração "${point.title}" criado.`);
          points.reload();
        }}
        onDismiss={() => {
          setCreating(false);
          setTitle('');
        }}
      >
        <FormField label="Nome" description="Guarda o ambiente como está agora, com segredos e senhas." errorText={titleError}>
          <Input value={title} onChange={({ detail }) => setTitle(detail.value)} placeholder="Antes do teste de carga" autoFocus />
        </FormField>
      </FormModal>

      <DeleteModal
        visible={deleting !== null}
        title="Excluir ponto de restauração"
        description={
          <>
            O ponto <b>{deleting?.title}</b> será excluído do banco do console. O ambiente atual não muda.
          </>
        }
        confirmationText="excluir"
        onConfirm={async () => {
          if (!deleting) return;
          await environmentApi.deleteRestorePoint(deleting.id);
          notifications.success(`Ponto de restauração "${deleting.title}" excluído.`);
          points.reload();
        }}
        onDismiss={() => setDeleting(null)}
      />
    </>
  );
}
