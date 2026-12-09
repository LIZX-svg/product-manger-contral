import { logger } from '@/utils/logger';
import { getToken } from '@/hooks/useAuth';

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1500;

const inFlightCalls = new Set<string>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * 通过 fetch + ReadableStream 读取后端 SSE 流式接口
 * 后端 POST /api/ai/generate-stream，body 为 JSON，返回 text/event-stream
 * 每个事件 data 字段为 { content: string } 形式的 JSON
 */
async function streamFromBackend(
  endpoint: string,
  body: Record<string, unknown>,
  onProgress?: (text: string) => void,
): Promise<string> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`/api${endpoint}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`流式请求失败 (${response.status}): ${errText}`);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('无法读取响应流');
  }

  const decoder = new TextDecoder('utf-8');
  let fullText = '';
  let buffer = '';
  let chunkCount = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    // 按行解析 SSE 格式：data: {...}\n\n
    const lines = buffer.split('\n');
    buffer = lines.pop() || ''; // 保留不完整的最后一行

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('data:')) {
        const dataStr = trimmed.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;

        try {
          const data = JSON.parse(dataStr);
          const content = data.content || data.text || data.delta || '';
          if (content) {
            fullText += content;
            chunkCount += 1;
            if (onProgress) {
              onProgress(fullText);
            }
          }
        } catch {
          // 非 JSON data 行，当作纯文本追加
          fullText += dataStr;
          if (onProgress) {
            onProgress(fullText);
          }
        }
      }
    }
  }

  // 处理 buffer 中剩余内容
  if (buffer.trim()) {
    const trimmed = buffer.trim();
    if (trimmed.startsWith('data:')) {
      const dataStr = trimmed.slice(5).trim();
      if (dataStr && dataStr !== '[DONE]') {
        try {
          const data = JSON.parse(dataStr);
          const content = data.content || data.text || '';
          if (content) {
            fullText += content;
          }
        } catch {
          fullText += dataStr;
        }
      }
    }
  }

  logger.info('流式生成结束', { chunkCount, totalLength: fullText.length });
  return fullText;
}

async function simulateFallbackStream(
  fallbackText: string,
  onProgress?: (text: string) => void,
): Promise<string> {
  const chunkSize = 80;
  let output = '';
  for (let i = 0; i < fallbackText.length; i += chunkSize) {
    output += fallbackText.slice(i, i + chunkSize);
    if (onProgress) {
      onProgress(output);
    }
    await sleep(20);
  }
  logger.info('降级流式输出完成', { totalLength: fallbackText.length });
  return fallbackText;
}

function isTransientError(err: unknown): boolean {
  if (err == null) return false;
  let msg = '';
  if (typeof err === 'string') msg = err;
  else if (err instanceof Error) msg = err.message;
  const lower = msg.toLowerCase();
  return /timeout|network|connection|502|503|504/.test(lower);
}

function extractErrorMessage(err: unknown): string {
  if (err == null) return '生成失败，请稍后重试';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  return '生成失败，请稍后重试';
}

export async function callProposalGeneratorStream(
  params: {
    categories: string[];
    rdDirection: string;
    complianceType: string;
    targetAudience: string;
    channelStrategy: string;
    trackApproach: string;
    count: string;
  },
  options?: {
    onProgress?: (text: string) => void;
    idempotencyKey?: string;
    fallbackText?: string;
    endpoint?: string;
  },
): Promise<{ text: string; usedFallback: boolean }> {
  const idemKey = options?.idempotencyKey ?? JSON.stringify(params);

  if (inFlightCalls.has(idemKey)) {
    throw new Error('生成任务已在进行中，请稍候再试');
  }

  inFlightCalls.add(idemKey);

  const endpoint = options?.endpoint || '/ai/generate-stream';

  try {
    let lastError: unknown = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
      if (attempt > 0) {
        logger.info('流式生成重试', { attempt, maxRetries: MAX_RETRIES });
        await sleep(RETRY_DELAY_MS * attempt);
      }

      try {
        logger.info('调用后端流式生成接口', { attempt, categories: params.categories });

        const text = await streamFromBackend(endpoint, params, options?.onProgress);
        return { text, usedFallback: false };
      } catch (err: unknown) {
        lastError = err;

        // 额度不足时使用降级数据
        const msg = extractErrorMessage(err);
        if (/额度|quota|rate.?limit/i.test(msg)) {
          logger.warn('AI 额度耗尽');
          if (options?.fallbackText) {
            logger.info('使用降级示例数据');
            const text = await simulateFallbackStream(options.fallbackText, options?.onProgress);
            return { text, usedFallback: true };
          }
          break;
        }

        if (!isTransientError(err)) {
          logger.warn('流式生成非瞬时错误，不重试', { error: msg });
          break;
        }

        if (attempt >= MAX_RETRIES) {
          logger.warn('流式生成重试次数已用完');
          break;
        }
      }
    }

    // 最后尝试降级
    if (options?.fallbackText) {
      logger.info('流式生成失败，使用降级示例数据');
      const text = await simulateFallbackStream(options.fallbackText, options?.onProgress);
      return { text, usedFallback: true };
    }

    throw new Error(extractErrorMessage(lastError) || '生成失败，请稍后重试');
  } finally {
    inFlightCalls.delete(idemKey);
  }
}

export default callProposalGeneratorStream;
