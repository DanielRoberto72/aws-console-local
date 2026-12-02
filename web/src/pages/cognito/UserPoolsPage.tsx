import Alert from '@cloudscape-design/components/alert';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import { LoadError } from '../../components/ErrorAlert';
import { useBreadcrumbs } from '../../layout/ConsoleLayout';
import { ResourceList } from '../catalog/ResourceList';
import { useCatalogType } from '../catalog/useCatalogType';

/** Lista de grupos de usuários; o nome leva ao detalhe próprio do Cognito. */
export function UserPoolsPage() {
  useBreadcrumbs([
    { text: 'Cognito', href: '/cognito/user-pools' },
    { text: 'Grupos de usuários', href: '/cognito/user-pools' },
  ]);
  const { service, type, error, reload } = useCatalogType('cognito', 'user-pool');
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (!service || !type) return <Spinner size="large" />;

  return (
    <SpaceBetween size="l">
      {service.notes && (
        <Alert type="info" header="No emulador">
          {service.notes}
        </Alert>
      )}
      <ResourceList service="cognito" type={type} variant="full-page" />
    </SpaceBetween>
  );
}
