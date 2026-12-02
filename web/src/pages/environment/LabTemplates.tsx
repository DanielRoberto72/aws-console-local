import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Cards from '@cloudscape-design/components/cards';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';
import { environmentApi, templateDownloadUrl, type LabTemplate } from '../../api/environment';
import { DeleteModal } from '../../components/DeleteModal';
import { LoadError } from '../../components/ErrorAlert';
import { FormModal } from '../../components/FormModal';
import type { Remote } from '../../hooks/useRemote';
import { useNotifications } from '../../layout/notifications';
import { useServiceDirectory } from '../../layout/serviceDirectory';
import { REPLACE_WARNING, resourcesText, type ReplaceRequest } from './confirmation';

interface LabTemplatesProps {
  templates: Remote<{ templates: LabTemplate[] }>;
  canReplace: boolean;
  busy: boolean;
  onReplace: (request: ReplaceRequest) => void;
}

const MAX_TITLE = 120;
const MAX_DESCRIPTION = 1000;

/** Modelos do repositório e os criados no console a partir do ambiente atual. */
export function LabTemplates({ templates, canReplace, busy, onReplace }: LabTemplatesProps) {
  const notifications = useNotifications();
  const { serviceName } = useServiceDirectory();
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deleting, setDeleting] = useState<LabTemplate | null>(null);

  const titleError = title.length > MAX_TITLE ? `Até ${MAX_TITLE} caracteres.` : undefined;
  const descriptionError = description.length > MAX_DESCRIPTION ? `Até ${MAX_DESCRIPTION} caracteres.` : undefined;

  const load = (t: LabTemplate) =>
    onReplace({
      title: 'Carregar modelo',
      description: (
        <>
          Carregar o modelo <b>{t.title}</b>? {REPLACE_WARNING}
        </>
      ),
      confirmationText: 'carregar',
      actionLabel: 'Carregar modelo',
      done: `Modelo ${t.title} carregado.`,
      run: () => environmentApi.loadTemplate(t.id),
    });

  return (
    <>
      <Cards<LabTemplate>
        header={
          <Header
            variant="h2"
            counter={templates.data ? `(${templates.data.templates.length})` : undefined}
            description="Cenários prontos para praticar. Carregar um modelo substitui o ambiente atual."
            actions={
              <Button disabled={busy} onClick={() => setSaving(true)}>
                Salvar ambiente atual como modelo
              </Button>
            }
          >
            Modelos de laboratório
          </Header>
        }
        loading={templates.loading && !templates.data}
        loadingText="Carregando modelos"
        items={templates.data?.templates ?? []}
        trackBy="id"
        cardDefinition={{
          header: (t) => (
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <span>{t.title}</span>
              {t.custom && <Badge color="blue">Criado no console</Badge>}
            </SpaceBetween>
          ),
          sections: [
            { id: 'description', content: (t) => t.description || <Box color="text-status-inactive">Sem descrição</Box> },
            { id: 'resources', header: 'Recursos', content: (t) => resourcesText(t.resources, serviceName) },
            {
              id: 'actions',
              content: (t) => (
                <SpaceBetween direction="horizontal" size="xs">
                  <Button disabled={!canReplace || busy} ariaLabel={`Carregar o modelo ${t.title}`} onClick={() => load(t)}>
                    Carregar
                  </Button>
                  {t.custom && (
                    <>
                      <Button iconName="download" href={templateDownloadUrl(t.id)} download ariaLabel={`Baixar o modelo ${t.title}`}>
                        Baixar
                      </Button>
                      <Button variant="icon" iconName="remove" ariaLabel={`Excluir o modelo ${t.title}`} onClick={() => setDeleting(t)} />
                    </>
                  )}
                </SpaceBetween>
              ),
            },
          ],
        }}
        cardsPerRow={[{ cards: 1 }, { minWidth: 700, cards: 3 }]}
        empty={templates.error ? <LoadError error={templates.error} onRetry={templates.reload} /> : 'Nenhum modelo disponível.'}
      />

      <FormModal
        visible={saving}
        title="Salvar ambiente atual como modelo"
        submitLabel="Salvar modelo"
        canSubmit={title.trim().length > 0 && !titleError && !descriptionError}
        onSubmit={async () => {
          const template = await environmentApi.saveTemplate(title.trim(), description.trim());
          notifications.success(`Modelo "${template.title}" salvo.`);
          templates.reload();
        }}
        onDismiss={() => {
          setSaving(false);
          setTitle('');
          setDescription('');
        }}
      >
        <Box variant="p">
          O modelo guarda o ambiente sem valores de segredos, parâmetros SecureString e senhas. O botão Baixar gera o arquivo no formato de{' '}
          <code>server/templates</code>, para incluir o modelo no repositório.
        </Box>
        <FormField label="Título" errorText={titleError}>
          <Input value={title} onChange={({ detail }) => setTitle(detail.value)} placeholder="API de pedidos" autoFocus />
        </FormField>
        <FormField label="Descrição - opcional" description="O que o cenário pratica." errorText={descriptionError}>
          <Textarea value={description} onChange={({ detail }) => setDescription(detail.value)} rows={3} />
        </FormField>
      </FormModal>

      <DeleteModal
        visible={deleting !== null}
        title="Excluir modelo"
        description={
          <>
            O modelo <b>{deleting?.title}</b> será excluído. O ambiente atual não muda.
          </>
        }
        confirmationText="excluir"
        onConfirm={async () => {
          if (!deleting) return;
          await environmentApi.deleteTemplate(deleting.id);
          notifications.success(`Modelo "${deleting.title}" excluído.`);
          templates.reload();
        }}
        onDismiss={() => setDeleting(null)}
      />
    </>
  );
}
