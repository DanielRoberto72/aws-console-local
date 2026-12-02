import { encode, json, request } from './http';

export interface EnvironmentStatus {
  /** Falso quando o console não consegue reiniciar o emulador (fora do compose, imagem antiga). */
  canReplace: boolean;
  reason: string | null;
}

export interface LabTemplate {
  id: string;
  title: string;
  description: string;
  /** Quantidade de recursos por serviço. */
  resources: Record<string, number>;
  /** Criado no console a partir de um ambiente; os do repositório não podem ser excluídos. */
  custom: boolean;
}

export interface RestorePoint {
  id: string;
  title: string;
  /** Criado pelo console antes de substituir o ambiente. */
  automatic: boolean;
  createdAt: string;
  emulatorVersion: string | null;
  resources: Record<string, number>;
  /** Tamanho do arquivo compactado, em bytes. */
  size: number;
}

/** Links diretos: o navegador baixa o arquivo com o nome enviado pelo servidor. */
export const exportUrl = (options: { redacted: boolean }) => `/api/environment/export${options.redacted ? '?redacted=true' : ''}`;
export const restorePointDownloadUrl = (id: string) => `/api/environment/restore-points/${encode(id)}/download`;
export const templateDownloadUrl = (id: string) => `/api/environment/templates/${encode(id)}/download`;

export const environmentApi = {
  status: (signal?: AbortSignal) => request<EnvironmentStatus>('/api/environment', { signal }),
  import: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ ok: true }>('/api/environment/import', { method: 'POST', body: form });
  },
  reset: () => request<{ ok: true }>('/api/environment/reset', { method: 'POST' }),

  restorePoints: (signal?: AbortSignal) => request<{ restorePoints: RestorePoint[] }>('/api/environment/restore-points', { signal }),
  createRestorePoint: (title: string) => request<RestorePoint>('/api/environment/restore-points', { method: 'POST', body: json({ title }) }),
  restore: (id: string) => request<{ ok: true }>(`/api/environment/restore-points/${encode(id)}/restore`, { method: 'POST' }),
  deleteRestorePoint: (id: string) => request<void>(`/api/environment/restore-points/${encode(id)}`, { method: 'DELETE' }),

  templates: (signal?: AbortSignal) => request<{ templates: LabTemplate[] }>('/api/environment/templates', { signal }),
  saveTemplate: (title: string, description: string) =>
    request<LabTemplate>('/api/environment/templates', { method: 'POST', body: json({ title, description }) }),
  loadTemplate: (id: string) => request<{ ok: true }>(`/api/environment/templates/${encode(id)}/load`, { method: 'POST' }),
  deleteTemplate: (id: string) => request<void>(`/api/environment/templates/${encode(id)}`, { method: 'DELETE' }),
};
