import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { catalogApi } from '../../api/catalog';
import { errorMessage } from '../../api/http';
import { LoadError } from '../../components/ErrorAlert';
import { useRemote } from '../../hooks/useRemote';
import { useBreadcrumbs } from '../../layout/ConsoleLayout';
import { useNotifications } from '../../layout/notifications';
import { CreateResourceModal } from '../catalog/CreateResourceModal';
import { FieldsForm } from '../catalog/FieldsForm';
import { formErrors, initialValues, toInput, type FormValues } from '../catalog/fields';
import { pickFields, useCatalogType } from '../catalog/useCatalogType';
import { instanceHref } from './InstancesPage';
import { instanceCountError, instanceNames, QUICK_RULES, wizardGroupName, type QuickRule } from './launch';

type GroupMode = 'create' | 'existing';

/** Assistente "Executar instâncias" em seções, como o do console, sobre a API do catálogo. */
export function LaunchInstancePage() {
  useBreadcrumbs([
    { text: 'EC2', href: '/ec2/home' },
    { text: 'Instâncias', href: '/ec2/instances' },
    { text: 'Executar uma instância', href: '/ec2/launch' },
  ]);
  const catalog = useCatalogType('ec2', 'instance');
  if (catalog.error) return <LoadError error={catalog.error} onRetry={catalog.reload} />;
  if (!catalog.type?.create) return <Spinner size="large" />;
  return <LaunchForm />;
}

function LaunchForm() {
  const navigate = useNavigate();
  const notifications = useNotifications();
  const { type } = useCatalogType('ec2', 'instance');
  const keyPairType = useCatalogType('ec2', 'key-pair').type;
  const allFields = type?.create?.fields ?? [];
  const [values, setValues] = useState<FormValues>(() => initialValues(allFields));
  const [showErrors, setShowErrors] = useState(false);
  const [count, setCount] = useState('1');
  const [groupMode, setGroupMode] = useState<GroupMode>('create');
  const [rules, setRules] = useState<Set<QuickRule>>(new Set(['ssh']));
  const [creatingKey, setCreatingKey] = useState(false);
  // Recria o seletor de pares de chaves para incluir o par criado agora.
  const [keyVersion, setKeyVersion] = useState(0);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string>();

  const groups = useRemote((signal) => catalogApi.list('ec2', 'security-group', undefined, signal), []);
  const subnets = useRemote((signal) => catalogApi.list('ec2', 'subnet', undefined, signal), []);

  const fields = {
    name: pickFields(type, ['name']),
    image: pickFields(type, ['imageId']),
    instanceType: pickFields(type, ['instanceType']),
    keyName: pickFields(type, ['keyName']),
    subnet: pickFields(type, ['subnetId']),
    groups: pickFields(type, ['securityGroupIds']),
  };
  const usedFields = groupMode === 'existing' ? allFields : allFields.filter((f) => f.name !== 'securityGroupIds');
  const errors = formErrors(usedFields, values);
  const countError = instanceCountError(count);
  const groupError = groupMode === 'existing' && !(values.securityGroupIds as string[] | undefined)?.length ? 'Escolha ao menos um grupo de segurança.' : null;
  const valid = !Object.keys(errors).length && !countError && !groupError;

  const newGroupName = wizardGroupName((groups.data?.rows ?? []).map((g) => String(g.attrs.groupName ?? g.name)));
  const form = (subset: typeof allFields) => <FieldsForm fields={subset} values={values} onChange={setValues} showErrors={showErrors} />;

  const toggleRule = (rule: QuickRule, checked: boolean) => {
    const next = new Set(rules);
    if (checked) next.add(rule);
    else next.delete(rule);
    setRules(next);
  };

  /** Grupo do assistente na VPC da sub-rede escolhida (ou na VPC padrão, sem sub-rede). */
  const createGroup = async (): Promise<string> => {
    const vpc = subnets.data?.rows.find((s) => s.id === values.subnetId)?.attrs.vpc;
    const { id } = await catalogApi.create('ec2', 'security-group', {
      groupName: newGroupName,
      // O EC2 só aceita ASCII na descrição do grupo (sem acentos).
      description: `${newGroupName} criado pelo assistente Executar instancia`,
      ...(vpc ? { vpcId: String(vpc) } : {}),
      ...(rules.size ? { ingress: [...rules].map((r) => QUICK_RULES[r].rule) } : {}),
    });
    return id;
  };

  const launch = async () => {
    setShowErrors(true);
    if (!valid || launching) return;
    setLaunching(true);
    setError(undefined);
    const launched: string[] = [];
    try {
      const securityGroupIds = groupMode === 'create' ? [await createGroup()] : undefined;
      const input = toInput(usedFields, values);
      for (const name of instanceNames(String(values.name ?? ''), Number(count))) {
        const { id } = await catalogApi.create('ec2', 'instance', { ...input, name: name ?? '', ...(securityGroupIds && { securityGroupIds }) });
        launched.push(id);
      }
      notifications.success(`Execução iniciada: ${launched.join(', ')}.`);
      navigate(launched.length === 1 ? instanceHref(launched[0]!) : '/ec2/instances');
    } catch (err) {
      const partial = launched.length ? ` Instâncias já executadas: ${launched.join(', ')}.` : '';
      setError(`${errorMessage(err)}${partial}`);
    } finally {
      setLaunching(false);
    }
  };

  const image = String(values.imageId || '-');
  const summary = (
    <Container header={<Header variant="h2">Resumo</Header>}>
      <SpaceBetween size="m">
        <FormField label="Número de instâncias" errorText={showErrors ? countError : null}>
          <Input type="number" value={count} onChange={({ detail }) => setCount(detail.value)} ariaLabel="Número de instâncias" />
        </FormField>
        <KeyValuePairs
          columns={1}
          items={[
            { label: 'Imagem de software (AMI)', value: image },
            { label: 'Tipo de servidor virtual (tipo de instância)', value: String(values.instanceType || '-') },
            { label: 'Firewall (grupo de segurança)', value: groupMode === 'create' ? `Novo grupo de segurança (${newGroupName})` : `${(values.securityGroupIds as string[]).length} existente(s)` },
            { label: 'Par de chaves', value: String(values.keyName || 'Sem par de chaves') },
          ]}
        />
        {error && <Alert type="error">{error}</Alert>}
        <SpaceBetween direction="horizontal" size="xs">
          <Button variant="link" onClick={() => navigate('/ec2/instances')} disabled={launching}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => void launch()} loading={launching}>
            Executar instância
          </Button>
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );

  return (
    <ContentLayout
      header={
        <Header variant="h1" description="O emulador registra a instância e o estado dela, mas não executa uma máquina de verdade.">
          Executar uma instância
        </Header>
      }
    >
      <Grid gridDefinition={[{ colspan: { default: 12, m: 8 } }, { colspan: { default: 12, m: 4 } }]}>
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Nome e tags</Header>}>{form(fields.name)}</Container>
          <Container header={<Header variant="h2" description="Imagem de máquina da AWS (AMI) disponível no emulador.">Imagens de aplicação e de sistema operacional</Header>}>
            {form(fields.image)}
          </Container>
          <Container header={<Header variant="h2">Tipo de instância</Header>}>{form(fields.instanceType)}</Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Use um par de chaves para se conectar à instância com segurança."
                actions={keyPairType?.create && <Button onClick={() => setCreatingKey(true)}>Criar novo par de chaves</Button>}
              >
                Par de chaves (login)
              </Header>
            }
          >
            <div key={keyVersion}>{form(fields.keyName)}</div>
          </Container>
          <Container header={<Header variant="h2">Configurações de rede</Header>}>
            <SpaceBetween size="m">
              {form(fields.subnet)}
              <FormField label="Firewall (grupos de segurança)">
                <RadioGroup
                  value={groupMode}
                  onChange={({ detail }) => setGroupMode(detail.value as GroupMode)}
                  items={[
                    { value: 'create', label: 'Criar grupo de segurança', description: `O grupo ${newGroupName} é criado com as regras marcadas abaixo.` },
                    { value: 'existing', label: 'Selecionar grupo de segurança existente' },
                  ]}
                />
              </FormField>
              {groupMode === 'create' ? (
                <SpaceBetween size="xs">
                  {(Object.keys(QUICK_RULES) as QuickRule[]).map((rule) => (
                    <Checkbox key={rule} checked={rules.has(rule)} onChange={({ detail }) => toggleRule(rule, detail.checked)}>
                      {QUICK_RULES[rule].label}
                    </Checkbox>
                  ))}
                  {rules.has('ssh') && (
                    <Box variant="small" color="text-status-warning">
                      Regras com origem 0.0.0.0/0 permitem acesso de qualquer endereço. No emulador isso é só um registro.
                    </Box>
                  )}
                </SpaceBetween>
              ) : (
                <SpaceBetween size="xs">
                  {form(fields.groups)}
                  {showErrors && groupError && <Box color="text-status-error">{groupError}</Box>}
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
        <div className="sticky-summary">{summary}</div>
      </Grid>
      {keyPairType && (
        <CreateResourceModal
          service="ec2"
          type={keyPairType}
          visible={creatingKey}
          onDismiss={() => setCreatingKey(false)}
          onCreated={({ id }) => {
            setValues((current) => ({ ...current, keyName: id }));
            setKeyVersion((v) => v + 1);
          }}
        />
      )}
    </ContentLayout>
  );
}
