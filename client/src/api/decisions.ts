import { axiosForBackend } from '@/api/client';
import { logger } from '@/utils/logger';
import type {
  DecisionRecord,
  DecisionActionRequest,
} from '@/api/types-shared';

const BASE_PATH = '/concepts/decisions';

export async function approveDecision(
  id: string,
  body: DecisionActionRequest,
): Promise<DecisionRecord> {
  logger.info('批准决策', { id });
  const response = await axiosForBackend.post(`${BASE_PATH}/${id}/approve`, body);
  return response.data;
}

export async function rejectDecision(
  id: string,
  body: DecisionActionRequest,
): Promise<DecisionRecord> {
  logger.info('驳回决策', { id });
  const response = await axiosForBackend.post(`${BASE_PATH}/${id}/reject`, body);
  return response.data;
}

export async function executeDecision(id: string): Promise<DecisionRecord> {
  logger.info('标记决策已执行', { id });
  const response = await axiosForBackend.post(`${BASE_PATH}/${id}/execute`);
  return response.data;
}
