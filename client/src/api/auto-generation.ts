import { axiosForBackend } from '@/api/client';
import { logger } from '@/utils/logger';
import type {
  AutoGenerationRun,
  AutoGenRunListResponse,
  AutoGenRunStatus,
} from '@/api/types-shared';

const BASE = '/auto-generation';

interface FetchRunsParams {
  page?: number;
  pageSize?: number;
  taskId?: string;
  status?: AutoGenRunStatus;
}

export async function fetchRuns(
  params: FetchRunsParams = {},
): Promise<AutoGenRunListResponse> {
  const { data } = await axiosForBackend.get<AutoGenRunListResponse>(
    `${BASE}/runs`,
    { params },
  );
  return data;
}

export async function fetchRun(id: string): Promise<AutoGenerationRun> {
  const { data } = await axiosForBackend.get<AutoGenerationRun>(
    `${BASE}/runs/${id}`,
  );
  return data;
}

export async function triggerRun(taskId: string): Promise<AutoGenerationRun> {
  try {
    const { data } = await axiosForBackend.post<AutoGenerationRun>(
      `${BASE}/trigger/${taskId}`,
    );
    return data;
  } catch (error: unknown) {
    logger.error('触发自动生成失败', error);
    throw error;
  }
}

export async function retryRun(runId: string): Promise<AutoGenerationRun> {
  try {
    const { data } = await axiosForBackend.post<AutoGenerationRun>(
      `${BASE}/retry/${runId}`,
    );
    return data;
  } catch (error: unknown) {
    logger.error('重试自动生成失败', error);
    throw error;
  }
}

export async function assessReadiness(taskId: string): Promise<{
  passed: boolean;
  reasons: string[];
}> {
  try {
    const { data } = await axiosForBackend.post<{
      passed: boolean;
      reasons: string[];
    }>(`${BASE}/assess/${taskId}`);
    return data;
  } catch (error: unknown) {
    logger.error('就绪评估失败', error);
    throw error;
  }
}
