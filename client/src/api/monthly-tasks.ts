import type { MonthlyTask, MonthlyTaskListResponse, CreateMonthlyTaskRequest, UpdateMonthlyTaskRequest } from '@shared/api.interface';
import { axiosForBackend } from '@/api/client';
import { logger } from '@/utils/logger';
import type {
  MonthlyTaskStatus,
  ExplorationType,
  MonthlyReportSnapshot,
  FinalizeReportRequest,
} from '@/api/types-shared';
import {
  MONTHLY_TASK_STATUS_LABELS,
  EXPLORATION_TYPE_LABELS,
} from '@/api/types-shared';

export { MONTHLY_TASK_STATUS_LABELS, EXPLORATION_TYPE_LABELS };

const BASE_PATH = '/monthly-tasks';

export async function getMonthlyTasks(query?: {
  page?: number;
  pageSize?: number;
  status?: string;
}): Promise<MonthlyTaskListResponse> {
  const params = new URLSearchParams();
  if (query?.page) params.set('page', String(query.page));
  if (query?.pageSize) params.set('pageSize', String(query.pageSize));
  if (query?.status) params.set('status', query.status);
  const queryString = params.toString() ? `?${params.toString()}` : '';
  logger.debug('获取月度任务列表', { query });
  const response = await axiosForBackend.get(`${BASE_PATH}${queryString}`);
  return response.data;
}

export async function getMonthlyTask(id: string): Promise<MonthlyTask> {
  logger.debug('获取月度任务详情', { id });
  const response = await axiosForBackend.get(`${BASE_PATH}/${id}`);
  return response.data;
}

export async function createMonthlyTask(
  body: CreateMonthlyTaskRequest,
): Promise<MonthlyTask> {
  logger.info('创建月度任务', { monthLabel: body.monthLabel });
  const response = await axiosForBackend.post(BASE_PATH, body);
  return response.data;
}

export async function createTaskAndGenerate(body: CreateMonthlyTaskRequest): Promise<{ task: MonthlyTask; generatedCount: number }> {
  const response = await axiosForBackend.post('/concepts/create-task-and-generate', body, { timeout: 180000 });
  return response.data;
}

export interface TaskGenerationJob {
  id: string; status: 'running' | 'completed' | 'failed' | 'awaiting_confirmation'; target: number; generated: number;
  conceptIds?: string[]; taskId?: string; task?: MonthlyTask; error?: string;
}
export async function startTaskGeneration(body: CreateMonthlyTaskRequest): Promise<TaskGenerationJob> {
  const { data } = await axiosForBackend.post<TaskGenerationJob>('/concepts/task-generation-jobs', body);
  return data;
}
export async function getTaskGeneration(id: string): Promise<TaskGenerationJob> {
  const { data } = await axiosForBackend.get<TaskGenerationJob>(`/concepts/task-generation-jobs/${id}`);
  return data;
}

export async function updateMonthlyTask(
  id: string,
  body: UpdateMonthlyTaskRequest,
): Promise<MonthlyTask> {
  logger.info('更新月度任务', { id });
  const response = await axiosForBackend.patch(`${BASE_PATH}/${id}`, body);
  return response.data;
}

export async function deleteMonthlyTask(id: string): Promise<void> {
  logger.info('删除月度任务', { id });
  await axiosForBackend.delete(`${BASE_PATH}/${id}`);
}

export async function archiveMonthlyTask(id: string): Promise<MonthlyTask> {
  logger.info('归档月度任务', { id });
  const response = await axiosForBackend.post(`${BASE_PATH}/${id}/archive`);
  return response.data;
}

export async function restoreMonthlyTask(id: string): Promise<MonthlyTask> {
  logger.info('恢复月度任务', { id });
  const response = await axiosForBackend.post(`${BASE_PATH}/${id}/restore`);
  return response.data;
}

export async function finalizeReport(
  id: string,
  body: FinalizeReportRequest = {},
): Promise<MonthlyReportSnapshot> {
  logger.info('定稿月报', { id });
  const response = await axiosForBackend.post(
    `${BASE_PATH}/${id}/finalize-report`,
    body,
  );
  return response.data;
}

export async function getReportSnapshot(
  id: string,
): Promise<MonthlyReportSnapshot> {
  logger.debug('获取月报快照', { id });
  const response = await axiosForBackend.get(
    `${BASE_PATH}/${id}/report-snapshot`,
  );
  return response.data;
}

export async function exportReportMarkdown(id: string): Promise<string> {
  logger.debug('导出月报 Markdown', { id });
  const response = await axiosForBackend.get(
    `${BASE_PATH}/${id}/report-export`,
    { responseType: 'text' },
  );
  return response.data;
}

export type { MonthlyTaskStatus, ExplorationType };

export async function startTaskIncrease(id: string, body: UpdateMonthlyTaskRequest & { expectedTargetConceptCount: number }): Promise<TaskGenerationJob> {
  const { data } = await axiosForBackend.post<TaskGenerationJob>(`/concepts/task-generation-jobs/${id}/increase`, body);
  return data;
}
