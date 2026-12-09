import { axiosForBackend } from '@/api/client';
import type {
  IntelligenceSource,
  IntelligenceCheckRun,
  CollectionResult,
  TranslatePendingResponse,
  DailyCheckConfig,
  CreateIntelligenceSourceRequest,
  UpdateIntelligenceSourceRequest,
  CollectionJob,
} from '@shared/api.interface';

export async function getIntelligenceSources(): Promise<IntelligenceSource[]> {
  const { data } = await axiosForBackend.get('/intelligence/sources');
  return data;
}

export async function createIntelligenceSource(
  body: CreateIntelligenceSourceRequest,
): Promise<IntelligenceSource> {
  const { data } = await axiosForBackend.post('/intelligence/sources', body);
  return data;
}

export async function updateIntelligenceSource(
  id: string,
  body: UpdateIntelligenceSourceRequest,
): Promise<IntelligenceSource> {
  const { data } = await axiosForBackend.patch(`/intelligence/sources/${id}`, body);
  return data;
}

export async function getCheckRuns(limit = 10): Promise<IntelligenceCheckRun[]> {
  const { data } = await axiosForBackend.get('/intelligence/check-runs', {
    params: { limit },
  });
  return data;
}

export async function getLatestCheckRun(): Promise<IntelligenceCheckRun | null> {
  const { data } = await axiosForBackend.get('/intelligence/check-runs/latest');
  return data;
}

export async function startCheckRun(body: {
  runType: 'first_backfill' | 'daily_increment';
  sourceCountTotal?: number;
}): Promise<{ id: string }> {
  const { data } = await axiosForBackend.post('/intelligence/check-runs/start', body);
  return data;
}

export async function finishCheckRun(
  id: string,
  body: {
    status: string;
    newCount?: number;
    updatedCount?: number;
    duplicateCount?: number;
    pendingVerificationCount?: number;
    coverageGaps?: string;
    failReason?: string;
    durationMs?: number;
    sourceCountSuccess?: number;
  },
): Promise<IntelligenceCheckRun> {
  const { data } = await axiosForBackend.patch(
    `/intelligence/check-runs/${id}/finish`,
    body,
  );
  return data;
}

export async function collect(sourceIds?: string[]): Promise<CollectionResult> {
  const { data } = await axiosForBackend.post('/intelligence/collect', { sourceIds });
  return data;
}

export async function translatePending(maxCount = 10): Promise<TranslatePendingResponse> {
  const { data } = await axiosForBackend.post('/intelligence/translate-pending', { maxCount }, { timeout: 600000 });
  return data;
}

export async function startCollection(sourceIds?: string[]): Promise<CollectionJob> {
  const { data } = await axiosForBackend.post('/intelligence/collection-jobs', { sourceIds });
  return data;
}

export async function getActiveCollection(): Promise<CollectionJob | null> {
  const { data } = await axiosForBackend.get('/intelligence/collection-jobs/active');
  return data;
}

export async function getCollectionJob(id: string): Promise<CollectionJob> {
  const { data } = await axiosForBackend.get(`/intelligence/collection-jobs/${id}`);
  return data;
}

export async function getIntelligenceConfig(): Promise<DailyCheckConfig> {
  const { data } = await axiosForBackend.get('/intelligence/config');
  return data;
}

export async function getSourceStats(): Promise<{
  total: number;
  active: number;
  paused: number;
  byAccessMethod: Record<string, number>;
  byTechnicalStatus: Record<string, number>;
}> {
  const { data } = await axiosForBackend.get('/intelligence/sources/stats');
  return data;
}

export async function toggleSourceStatus(
  id: string,
  status: string,
): Promise<IntelligenceSource> {
  const { data } = await axiosForBackend.patch(
    `/intelligence/sources/${id}/toggle`,
    { status },
  );
  return data;
}

export async function testSource(id: string): Promise<{
  httpStatus: number;
  contentType: string;
  itemCount: number;
  durationMs: number;
  error?: string;
}> {
  const { data } = await axiosForBackend.post(
    `/intelligence/sources/${id}/test`,
  );
  return data;
}

export async function updateWebsiteSchedule(body: import('@shared/api.interface').WebsiteSchedule): Promise<DailyCheckConfig> {
  const { data } = await axiosForBackend.patch('/intelligence/config/website-schedule', body);
  return data;
}
