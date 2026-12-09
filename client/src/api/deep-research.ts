import { axiosForBackend } from '@/api/client';
import { logger } from '@/utils/logger';

export interface DeepResearchReport {
  id: string;
  conceptId: string;
  conceptName?: string;
  framework: 'wukansanding' | 'nine_module';
  status: 'draft' | 'completed';
  conclusion?: 'pending' | 'proceed_validation' | 'more_evidence' | 'adjust' | 'suspend';
  version?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DeepResearchListQuery {
  page?: number;
  pageSize?: number;
  status?: string;
  search?: string;
}

export interface DeepResearchListResponse {
  items: DeepResearchReport[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listDeepResearchReports(
  query: DeepResearchListQuery = {},
): Promise<DeepResearchListResponse> {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize));
  if (query.status) params.set('status', query.status);
  if (query.search) params.set('search', query.search);

  const { data } = await axiosForBackend.get<DeepResearchListResponse>(
    `/deep-research?${params.toString()}`,
  );
  return data;
}

export async function getDeepResearchReport(id: string): Promise<DeepResearchReport> {
  logger.info('获取深研报告详情', { id });
  const { data } = await axiosForBackend.get<DeepResearchReport>(`/deep-research/${id}`);
  return data;
}

export async function getDeepResearchReportByConcept(
  conceptId: string,
): Promise<DeepResearchReportV2> {
  logger.info('按概念获取深研报告', { conceptId });
  const { data } = await axiosForBackend.get<DeepResearchReportV2>(
    `/deep-research/concept/${conceptId}`,
  );
  return data;
}

export interface DeepResearchReportV2 {
  id: string;
  conceptId: string;
  version: number;
  framework: 'wukansanding' | 'nine_module';
  status: 'draft' | 'completed';
  isFinalized: boolean;
  conclusion: string;
  conclusionReason: string;
  requiredResources: string;
  nextDecisionEvidence: string;
  home: Record<string, FieldBlock>;
  macroIndustry: Record<string, FieldBlock>;
  competition: Record<string, FieldBlock>;
  product: Record<string, FieldBlock>;
  consumer: Record<string, FieldBlock>;
  opportunity: Record<string, FieldBlock>;
  referencedItems: unknown[];
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface FieldBlock {
  type: 'auto' | 'manual';
  content?: string;
  sources?: { label?: string; url?: string }[];
  evidenceBoundary?: { supports?: string; cannotClaim?: string };
  fillStatus?: 'pending' | 'filled';
  manualText?: string;
  attachments?: { name?: string; url?: string }[];
  sourceLabel?: string;
}

export async function createDeepResearchReport(
  report: Partial<DeepResearchReport>,
): Promise<DeepResearchReport> {
  const { data } = await axiosForBackend.post<DeepResearchReport>(
    '/deep-research',
    report,
  );
  return data;
}

export async function updateDeepResearchReport(
  id: string,
  updates: Partial<DeepResearchReport>,
): Promise<DeepResearchReport> {
  const { data } = await axiosForBackend.patch<DeepResearchReport>(
    `/deep-research/${id}`,
    updates,
  );
  return data;
}

/**
 * 调用 AI 流式生成深研内容
 * 使用 fetch + ReadableStream 解析 SSE
 */
export async function generateDeepResearchContent(
  params: {
    conceptId: string;
    module: string;
    prompt?: string;
  },
  onChunk?: (text: string) => void,
): Promise<string> {
  logger.info('开始生成深研内容', { conceptId: params.conceptId, module: params.module });

  const response = await fetch('/api/ai/generate-deep-research', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${localStorage.getItem('auth_token') || ''}`,
    },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`生成失败: ${response.status} ${errorText}`);
  }

  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let fullText = '';

  if (!reader) {
    throw new Error('响应流不可用');
  }

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    const chunk = decoder.decode(value, { stream: true });
    const lines = chunk.split('\n');

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;

      const dataStr = trimmed.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;

      try {
        const data = JSON.parse(dataStr);
        const content = data.content || data.text || data.delta || '';
        if (content) {
          fullText += content;
          onChunk?.(content);
        }
      } catch {
        // 可能是普通字符串，直接追加
        if (dataStr && dataStr !== '[DONE]') {
          fullText += dataStr;
          onChunk?.(dataStr);
        }
      }
    }
  }

  return fullText;
}
