import { axiosForBackend } from '@/api/client';
import type {
  OpportunityItem,
  OpportunityItemListQuery,
  OpportunityItemListResponse,
  OpportunityStats,
  CreateOpportunityItemRequest,
  UpdateOpportunityItemRequest,
  UpsertOpportunityItemRequest,
  UpsertOpportunityItemResponse,
  OpportunityItemSource,
} from '@shared/api.interface';

export async function getOpportunityItems(
  params?: OpportunityItemListQuery,
): Promise<OpportunityItemListResponse> {
  const { data } = await axiosForBackend.get('/opportunity-items', { params });
  return data;
}

export async function getOpportunityItem(id: string): Promise<OpportunityItem> {
  const { data } = await axiosForBackend.get(`/opportunity-items/${id}`);
  return data;
}

export async function getOpportunityStats(): Promise<OpportunityStats> {
  const { data } = await axiosForBackend.get('/opportunity-items/stats');
  return data;
}

export async function importOpportunityLink(url: string): Promise<OpportunityItem> {
  const { data } = await axiosForBackend.post('/opportunity-items/from-link', { url });
  return data;
}

export async function createOpportunityItem(
  body: CreateOpportunityItemRequest,
): Promise<OpportunityItem> {
  const { data } = await axiosForBackend.post('/opportunity-items', body);
  return data;
}

export async function updateOpportunityTags(id: string, edits: import('@shared/opportunity-tagging').TagGroupEdit[]): Promise<OpportunityItem> {
  const { data } = await axiosForBackend.patch(`/opportunity-items/${id}/tags`, { edits });
  return data;
}

export async function updateOpportunityItem(
  id: string,
  body: UpdateOpportunityItemRequest,
): Promise<OpportunityItem> {
  const { data } = await axiosForBackend.patch(`/opportunity-items/${id}`, body);
  return data;
}

export async function upsertOpportunityItem(
  body: UpsertOpportunityItemRequest,
): Promise<UpsertOpportunityItemResponse> {
  const { data } = await axiosForBackend.post('/opportunity-items/upsert', body);
  return data;
}

export async function getOpportunityItemsBatch(
  ids: string[],
): Promise<{ items: OpportunityItem[] }> {
  const { data } = await axiosForBackend.get('/opportunity-items/batch', {
    params: { ids },
  });
  return data;
}

export async function softDeleteItem(id: string): Promise<{ success: boolean }> {
  const { data } = await axiosForBackend.delete(`/opportunity-items/${id}`);
  return data;
}

export async function restoreItem(id: string): Promise<OpportunityItem> {
  const { data } = await axiosForBackend.post(`/opportunity-items/${id}/restore`);
  return data;
}

export async function getItemSources(
  itemId: string,
): Promise<{ items: OpportunityItemSource[] }> {
  const { data } = await axiosForBackend.get(`/opportunity-items/${itemId}/sources`);
  return data;
}

export async function addItemSource(
  itemId: string,
  body: Omit<OpportunityItemSource, 'id' | 'itemId' | 'createdAt' | 'updatedAt' | 'updatedBy'>,
): Promise<OpportunityItemSource> {
  const { data } = await axiosForBackend.post(`/opportunity-items/${itemId}/sources`, body);
  return data;
}

export async function updateItemSource(
  sourceId: string,
  body: Partial<Omit<OpportunityItemSource, 'id' | 'itemId' | 'createdAt' | 'updatedAt' | 'updatedBy'>>,
): Promise<OpportunityItemSource> {
  const { data } = await axiosForBackend.patch(`/opportunity-items/sources/${sourceId}`, body);
  return data;
}

export async function deleteItemSource(
  sourceId: string,
): Promise<{ success: boolean }> {
  const { data } = await axiosForBackend.delete(`/opportunity-items/sources/${sourceId}`);
  return data;
}
