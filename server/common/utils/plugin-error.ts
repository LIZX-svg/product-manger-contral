// AI 调用错误分类工具（适配 standalone 版，从原平台 plugin-error 迁移）
// 统一的错误类型判断，供各业务模块的 AI 调用 catch 分支使用

const RATE_LIMIT_MESSAGE_PATTERNS = [
  '额度已用尽',
  '额度不足',
  '配额已用尽',
  'quota exceed',
  'rate limit',
  'RateLimit',
  'insufficient_quota',
];

const TIMEOUT_PATTERNS = [
  'timeout',
  'timed out',
  '超时',
  'ETIMEDOUT',
  '504',
  'gateway timeout',
];

export type AiErrorType =
  | 'rate_limit'
  | 'timeout'
  | 'parse_error'
  | 'param_error'
  | 'service_error';

export interface AiErrorInfo {
  type: AiErrorType;
  message: string;
  rawMessage: string;
}

function extractRawMessage(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>;
    if (typeof e.message === 'string') return e.message;
    if (typeof e.error === 'string') return e.error;
    if (
      e.response &&
      typeof e.response === 'object' &&
      e.response !== null
    ) {
      const resp = e.response as Record<string, unknown>;
      if (
        resp.data &&
        typeof resp.data === 'object' &&
        resp.data !== null
      ) {
        const data = resp.data as Record<string, unknown>;
        if (data.error && typeof data.error === 'object') {
          const errData = data.error as Record<string, unknown>;
          if (typeof errData.message === 'string') return errData.message;
        }
      }
    }
  }
  return String(err);
}

export function classifyPluginError(err: unknown): AiErrorInfo {
  const rawMessage = extractRawMessage(err);
  const lowerMsg = rawMessage.toLowerCase();

  if (
    RATE_LIMIT_MESSAGE_PATTERNS.some((p: string) =>
      lowerMsg.includes(p.toLowerCase()),
    )
  ) {
    return {
      type: 'rate_limit',
      message: 'AI 额度已用尽，请联系管理员补充额度后再试',
      rawMessage,
    };
  }

  if (
    TIMEOUT_PATTERNS.some((p: string) => lowerMsg.includes(p.toLowerCase()))
  ) {
    return {
      type: 'timeout',
      message: 'AI 生成超时，请稍后重试',
      rawMessage,
    };
  }

  if (lowerMsg.includes('json') && lowerMsg.includes('parse')) {
    return {
      type: 'parse_error',
      message: 'AI 返回内容解析失败，请重试',
      rawMessage,
    };
  }

  if (
    lowerMsg.includes('参数') ||
    lowerMsg.includes('invalid') ||
    lowerMsg.includes('validation') ||
    lowerMsg.includes('bad request')
  ) {
    return {
      type: 'param_error',
      message: `参数错误：${rawMessage}`,
      rawMessage,
    };
  }

  return {
    type: 'service_error',
    message: 'AI 服务异常，请稍后重试',
    rawMessage,
  };
}

export function isPluginRateLimitError(err: unknown): boolean {
  return classifyPluginError(err).type === 'rate_limit';
}
