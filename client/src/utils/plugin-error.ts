const RATE_LIMIT_PATTERNS = [
  '额度已用尽',
  '额度不足',
  '配额已用尽',
  'quota exceed',
  'rate limit',
  'RateLimit',
  'RATE_LIMIT_EXCEEDED',
];

const TRANSIENT_PATTERNS = [
  'timeout',
  'timed out',
  '超时',
  'network',
  '网络',
  'connection',
  '连接',
  '502',
  '503',
  '504',
  'bad gateway',
  'service unavailable',
  'gateway timeout',
  'econnreset',
  'econnrefused',
];

const PARSE_ERROR_PATTERNS = [
  '无法解析',
  '解析失败',
  '格式不正确',
  '格式异常',
  'json parse',
  'JSON',
  'parse error',
];

export type PluginErrorType =
  | 'rate_limit'
  | 'timeout'
  | 'parse_error'
  | 'service_error';

const RATE_LIMIT_HINT = '（AI 额度已用尽，请联系应用管理员补充额度后再试）';
const TIMEOUT_MESSAGE = 'AI 生成超时，请减少生成数量或稍后重试';
const SERVICE_ERROR_MESSAGE = 'AI 服务异常，请稍后重试';

function getErrorMessage(err: unknown): string {
  if (err == null) return '';
  if (typeof err === 'string') return err;
  if (typeof err !== 'object') return String(err);

  const e = err as Record<string, unknown>;
  let message = typeof e.message === 'string' ? e.message : '';

  if (!message && typeof e.error === 'object' && e.error !== null) {
    const inner = e.error as Record<string, unknown>;
    message = typeof inner.message === 'string' ? inner.message : '';
  }

  if (!message) {
    const resp = e.response as Record<string, unknown> | undefined;
    if (resp && typeof resp.data === 'object' && resp.data !== null) {
      const data = resp.data as Record<string, unknown>;
      const errData = data.error as Record<string, unknown> | undefined;
      if (errData && typeof errData.message === 'string') {
        message = errData.message;
      }
    }
  }

  if (!message && typeof e.rawMessage === 'string') {
    message = e.rawMessage;
  }

  return message;
}

function getErrorName(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>;
    if (typeof e.name === 'string') return e.name;
  }
  return '';
}

function getErrorCode(err: unknown): string {
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>;
    if (typeof e.code === 'string') return e.code;
    if (typeof e.rateLimitCode === 'string') return e.rateLimitCode;
  }
  return '';
}

export function isRateLimitError(err: unknown): boolean {
  if (err == null) return false;

  const message = getErrorMessage(err);
  const name = getErrorName(err);
  const code = getErrorCode(err);
  const lowerMsg = message.toLowerCase();
  const lowerName = name.toLowerCase();
  const upperCode = code.toUpperCase();

  if (lowerName.includes('ratelimit')) return true;
  if (upperCode.includes('RATE_LIMIT') || upperCode.includes('QUOTA')) return true;

  return RATE_LIMIT_PATTERNS.some((p: string) =>
    lowerMsg.includes(p.toLowerCase()),
  );
}

export function isTransientError(err: unknown): boolean {
  if (isRateLimitError(err)) return false;

  const message = getErrorMessage(err);
  const lower = message.toLowerCase();
  return TRANSIENT_PATTERNS.some((p: string) => lower.includes(p.toLowerCase()));
}

export function isParseError(err: unknown): boolean {
  const message = getErrorMessage(err);
  const lower = message.toLowerCase();
  return PARSE_ERROR_PATTERNS.some((p: string) =>
    lower.includes(p.toLowerCase()),
  );
}

export function classifyPluginError(err: unknown): PluginErrorType {
  if (isRateLimitError(err)) return 'rate_limit';
  if (isParseError(err)) return 'parse_error';

  const message = getErrorMessage(err);
  const lower = message.toLowerCase();
  if (TRANSIENT_PATTERNS.some((p: string) => lower.includes(p.toLowerCase()))) {
    return 'timeout';
  }
  return 'service_error';
}

export function extractPluginErrorMessage(err: unknown): string {
  if (err == null) return SERVICE_ERROR_MESSAGE;

  const type = classifyPluginError(err);
  const rawMessage = getErrorMessage(err);

  switch (type) {
    case 'rate_limit':
      if (rawMessage && rawMessage.includes('额度') && rawMessage.includes('联系')) {
        return rawMessage;
      }
      return rawMessage
        ? `${rawMessage}${RATE_LIMIT_HINT}`
        : `AI 额度已用尽${RATE_LIMIT_HINT}`;
    case 'timeout':
      return TIMEOUT_MESSAGE;
    case 'parse_error':
      return rawMessage || 'AI 返回内容解析失败，请重试';
    case 'service_error':
    default:
      return rawMessage && rawMessage.length < 100
        ? rawMessage
        : SERVICE_ERROR_MESSAGE;
  }
}

export function getRateLimitHint(): string {
  return RATE_LIMIT_HINT;
}
