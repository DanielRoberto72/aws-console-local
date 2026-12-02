import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { catalogApi, type ResourceRow } from '../../api/catalog';
import { errorMessage } from '../../api/http';
import { DeleteModal } from '../../components/DeleteModal';
import { useNotifications } from '../../layout/notifications';
import { ACTION_LABELS, allowedActions, type InstanceAction } from './instanceState';

const ORDER: InstanceAction[] = ['StopInstances', 'StartInstances', 'RebootInstances', 'terminate'];

const DONE: Record<InstanceAction, string> = {
  StartInstances: 'Início solicitado',
  StopInstances: 'Interrupção solicitada',
  RebootInstances: 'Reinicialização solicitada',
  terminate: 'Encerramento solicitado',
};

const run = (action: InstanceAction, id: string) =>
  action === 'terminate' ? catalogApi.remove('ec2', 'instance', id) : catalogApi.action('ec2', 'instance', action, id, {});

interface InstanceStateMenuProps {
  instances: readonly ResourceRow[];
  variant?: 'normal' | 'primary';
  onDone: (action: InstanceAction) => void;
}

/** Menu "Estado da instância": aplica a ação a todas as instâncias selecionadas. */
export function InstanceStateMenu({ instances, variant = 'normal', onDone }: InstanceStateMenuProps) {
  const notifications = useNotifications();
  const [running, setRunning] = useState(false);
  const [terminating, setTerminating] = useState(false);
  const allowed = allowedActions(instances.map((i) => i.status?.label));
  const names = instances.map((i) => i.name).join(', ');

  const apply = async (action: InstanceAction) => {
    const results = await Promise.allSettled(instances.map((i) => run(action, i.id)));
    const failures = results.flatMap((r, index) => (r.status === 'rejected' ? [`${instances[index]!.name}: ${errorMessage(r.reason)}`] : []));
    const succeeded = results.length - failures.length;
    if (succeeded) notifications.success(`${DONE[action]} para ${succeeded} instância(s).`);
    if (failures.length) notifications.failure(`${ACTION_LABELS[action]} falhou`, new Error(failures.join('; ')));
    onDone(action);
  };

  const choose = async (action: InstanceAction) => {
    if (action === 'terminate') {
      setTerminating(true);
      return;
    }
    setRunning(true);
    try {
      await apply(action);
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <ButtonDropdown
        variant={variant}
        loading={running}
        disabled={!instances.length}
        items={ORDER.map((action) => ({ id: action, text: ACTION_LABELS[action], disabled: !allowed.has(action) }))}
        onItemClick={({ detail }) => void choose(detail.id as InstanceAction)}
      >
        Estado da instância
      </ButtonDropdown>
      <DeleteModal
        visible={terminating}
        title="Encerrar (excluir) instância"
        description={
          <>
            Encerrar <b>{names}</b>? A instância some da lista e não pode ser iniciada de novo.
          </>
        }
        confirmationText="encerrar"
        actionLabel="Encerrar"
        onConfirm={() => apply('terminate')}
        onDismiss={() => setTerminating(false)}
      />
    </>
  );
}
