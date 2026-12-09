import { isAxiosError } from 'axios';
import { axiosForBackend } from '@/api/client';
import type { ConceptListQuery } from '@/api/concepts';

type ConceptWordRequest = { ids: string[] }
  | { filters: Omit<ConceptListQuery, 'page' | 'pageSize'>; excludedIds: string[] };

export async function downloadConceptWord(request: ConceptWordRequest) {
  const { data, headers } = await axiosForBackend.post<Blob>('/concepts/export-word', request, { responseType: 'blob', timeout: 0 })
    .catch(async (error: unknown) => {
      const body = isAxiosError(error) && error.response?.data;
      if (body instanceof Blob) {
        const payload = await body.text().then(JSON.parse).catch(() => undefined);
        const message = payload?.error?.message ?? payload?.message;
        if (typeof message === 'string') throw new Error(message);
      }
      throw new Error('导出失败，请核对所选概念卡后重试。');
    });
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(String(headers['content-disposition'] ?? ''))?.[1];
  const link = document.createElement('a');
  link.download = encoded ? decodeURIComponent(encoded) : data.type !== 'application/zip' ? '概念卡.docx' : '概念卡.zip';
  const url = URL.createObjectURL(data);
  link.href = url;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
