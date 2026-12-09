import { axiosForBackend } from '@/api/client';
import type {
  Proposal,
  ProposalStatus,
} from '@/api/types-shared';

export interface ProposalListQuery {
  page?: number;
  pageSize?: number;
  status?: ProposalStatus;
  search?: string;
  category?: string;
}

export interface ProposalListResponse {
  items: Proposal[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listProposals(
  query: ProposalListQuery = {},
): Promise<ProposalListResponse> {
  const params = new URLSearchParams();
  if (query.page !== undefined) params.set('page', String(query.page));
  if (query.pageSize !== undefined) params.set('pageSize', String(query.pageSize));
  if (query.status) params.set('status', query.status);
  if (query.search) params.set('search', query.search);
  if (query.category) params.set('category', query.category);

  const { data } = await axiosForBackend.get<ProposalListResponse>(
    `/proposals?${params.toString()}`,
  );
  return data;
}

export async function getProposal(id: string): Promise<Proposal> {
  const { data } = await axiosForBackend.get<Proposal>(`/proposals/${id}`);
  return data;
}

export async function createProposal(
  proposal: Partial<Proposal>,
): Promise<Proposal> {
  const { data } = await axiosForBackend.post<Proposal>('/proposals', proposal);
  return data;
}

export async function updateProposal(
  id: string,
  updates: Partial<Proposal>,
): Promise<Proposal> {
  const { data } = await axiosForBackend.patch<Proposal>(`/proposals/${id}`, updates);
  return data;
}

export async function deleteProposal(id: string): Promise<void> {
  await axiosForBackend.delete(`/proposals/${id}`);
}

export interface GenerateProposalRequest {
  categories: string[];
  rdDirection: string;
  complianceType: string;
  targetAudience: string;
  channelStrategy: string;
  trackApproach: string;
  count: number;
}

export interface GenerateProposalResponse {
  proposals: Proposal[];
  usedFallback?: boolean;
}

export async function generateProposals(
  form: GenerateProposalRequest,
  onProgress?: (text: string) => void,
): Promise<GenerateProposalResponse> {
  const { data } = await axiosForBackend.post<GenerateProposalResponse>(
    '/proposals/generate',
    form,
  );
  if (onProgress && data.proposals?.length) {
    onProgress(JSON.stringify(data.proposals, null, 2));
  }
  return data;
}
