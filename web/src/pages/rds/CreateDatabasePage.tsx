import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { catalogApi } from '../../api/catalog';
import { errorMessage } from '../../api/http';
import { LoadError } from '../../components/ErrorAlert';
import { useBreadcrumbs } from '../../layout/ConsoleLayout';
import { useNotifications } from '../../layout/notifications';
import { FieldsForm } from '../catalog/FieldsForm';
import { formErrors, initialValues, toInput, type FormValues } from '../catalog/fields';
import { pickFields, useCatalogType } from '../catalog/useCatalogType';
import { databaseHref } from './DatabasesPage';

const ENGINE_DESCRIPTIONS: Record<string, string> = {
  postgres: 'Banco relacional de código aberto com recursos avançados.',
  mysql: 'O banco relacional de código aberto mais usado.',
  mariadb: 'Bifurcação do MySQL mantida pela comunidade.',
};

export function CreateDatabasePage() {
  useBreadcrumbs([
    { text: 'RDS', href: '/rds/databases' },
    { text: 'Bancos de dados', href: '/rds/databases' },
    { text: 'Criar banco de dados', href: '/rds/create' },
  ]);
  const catalog = useCatalogType('rds', 'db-instance');
  if (catalog.error) return <LoadError error={catalog.error} onRetry={catalog.reload} />;
  if (!catalog.type?.create) return <Spinner size="large" />;
  return <CreateDatabaseForm />;
}

function CreateDatabaseForm() {
  const navigate = useNavigate();
  const notifications = useNotifications();
  const { type } = useCatalogType('rds', 'db-instance');
  const fields = type?.create?.fields ?? [];
  const [values, setValues] = useState<FormValues>(() => initialValues(fields));
  const [confirm, setConfirm] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  const engines = fields.find((f) => f.name === 'engine')?.options ?? [];
  const confirmError = confirm !== values.password ? 'As senhas não conferem.' : null;
  const valid = !Object.keys(formErrors(fields, values)).length && !confirmError;
  const form = (names: string[]) => <FieldsForm fields={pickFields(type, names)} values={values} onChange={setValues} showErrors={showErrors} />;

  const submit = async () => {
    setShowErrors(true);
    if (!valid || submitting) return;
    setSubmitting(true);
    setError(undefined);
    try {
      const { id } = await catalogApi.create('rds', 'db-instance', toInput(fields, values));
      notifications.success(`Criação do banco "${id}" iniciada.`);
      navigate(databaseHref(id));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ContentLayout header={<Header variant="h1">Criar banco de dados</Header>}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Form
          errorText={error}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button formAction="none" variant="link" onClick={() => navigate('/rds/databases')} disabled={submitting}>
                Cancelar
              </Button>
              <Button variant="primary" loading={submitting}>
                Criar banco de dados
              </Button>
            </SpaceBetween>
          }
        >
          <SpaceBetween size="l">
            <Container header={<Header variant="h2">Opções do mecanismo</Header>}>
              <FormField label="Tipo de mecanismo" stretch>
                <Tiles
                  value={String(values.engine)}
                  onChange={({ detail }) => setValues({ ...values, engine: detail.value })}
                  columns={3}
                  items={engines.map((e) => ({ value: e.value, label: e.label, description: ENGINE_DESCRIPTIONS[e.value] }))}
                />
              </FormField>
            </Container>
            <Container header={<Header variant="h2">Configurações</Header>}>
              <SpaceBetween size="m">
                {form(['id'])}
                <Box variant="h3">Configurações de credenciais</Box>
                {form(['username', 'password'])}
                <FormField label="Confirmar senha principal" errorText={showErrors ? confirmError : null}>
                  <Input type="password" value={confirm} onChange={({ detail }) => setConfirm(detail.value)} ariaLabel="Confirmar senha principal" />
                </FormField>
              </SpaceBetween>
            </Container>
            <Container header={<Header variant="h2">Configuração da instância</Header>}>{form(['class'])}</Container>
            <Container header={<Header variant="h2">Armazenamento</Header>}>{form(['storage'])}</Container>
            <Container>
              <ExpandableSection headerText="Configuração adicional" variant="footer">
                {form(['dbName'])}
              </ExpandableSection>
            </Container>
            <Alert type="info">
              O banco roda de verdade no emulador. O console repassa a porta dele para uma porta fixa nesta máquina, mostrada em "Endpoint local" depois da criação.
            </Alert>
          </SpaceBetween>
        </Form>
      </form>
    </ContentLayout>
  );
}
