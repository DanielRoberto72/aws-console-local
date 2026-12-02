import type { ServiceMeta, TypeMeta } from '../../api/catalog';
import { useServiceDirectory } from '../../layout/serviceDirectory';

export interface CatalogTypeState {
  service?: ServiceMeta;
  type?: TypeMeta;
  loading: boolean;
  error: unknown;
  reload: () => void;
}

/** Metadados de um tipo do catálogo para as telas próprias (campos de criação, ações). */
export function useCatalogType(serviceId: string, typeKey: string): CatalogTypeState {
  const directory = useServiceDirectory();
  const service = directory.catalogService(serviceId);
  return {
    service,
    type: service?.types.find((t) => t.key === typeKey),
    loading: directory.catalogLoading && !directory.catalog.length,
    error: directory.catalog.length ? undefined : directory.catalogError,
    reload: directory.reloadCatalog,
  };
}

/** Campos de criação escolhidos pelo nome, para montar formulários em seções. */
export function pickFields(type: TypeMeta | undefined, names: readonly string[]) {
  const fields = type?.create?.fields ?? [];
  return names.flatMap((name) => fields.filter((f) => f.name === name));
}
