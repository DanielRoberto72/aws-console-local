import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';
import { catalogApi, type ResourceRow } from '../../api/catalog';
import { DeleteModal } from '../../components/DeleteModal';
import { useAction } from '../../hooks/useAction';
import { useNotifications } from '../../layout/notifications';

interface DatabaseActionsProps {
  database: ResourceRow | undefined;
  onRebooted: () => void;
  onDeleted: () => void;
}

/** Menu "Ações" de um banco: reinicializar e excluir (sem snapshot final). */
export function DatabaseActions({ database, onRebooted, onDeleted }: DatabaseActionsProps) {
  const notifications = useNotifications();
  const reboot = useAction();
  const [deleting, setDeleting] = useState(false);
  const available = database?.status?.label === 'available';

  return (
    <>
      <ButtonDropdown
        loading={reboot.running}
        disabled={!database}
        items={[
          { id: 'reboot', text: 'Reinicializar', disabled: !available },
          { id: 'delete', text: 'Excluir', disabled: !database || database.status?.label === 'deleting' },
        ]}
        onItemClick={async ({ detail }) => {
          if (!database) return;
          if (detail.id === 'delete') {
            setDeleting(true);
            return;
          }
          const ok = await reboot.run(
            () => catalogApi.action('rds', 'db-instance', 'RebootDBInstance', database.id, {}),
            `Reinicialização de "${database.id}" solicitada.`,
            `Falha ao reinicializar "${database.id}"`,
          );
          if (ok) onRebooted();
        }}
      >
        Ações
      </ButtonDropdown>
      <DeleteModal
        visible={deleting}
        title={`Excluir ${database?.id ?? ''}`}
        description={
          <>
            O banco <b>{database?.id}</b> é excluído sem snapshot final. As tabelas e linhas dele são perdidas.
          </>
        }
        confirmationText="excluir"
        onConfirm={async () => {
          await catalogApi.remove('rds', 'db-instance', database!.id);
          notifications.success(`Exclusão de "${database!.id}" solicitada.`);
          onDeleted();
        }}
        onDismiss={() => setDeleting(false)}
      />
    </>
  );
}
