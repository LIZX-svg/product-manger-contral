// 简易 logger 包装，保持与 @lark-apaas/client-toolkit/logger 相同的 API
// 业务代码替换 import 后无需修改调用方式

interface LogWithMeta {
  level: 'debug' | 'info' | 'warn' | 'error' | 'success';
  args: unknown[];
  meta?: Record<string, unknown>;
}

const formatPrefix = (level: string): string => {
  const timestamp = new Date().toISOString();
  return `[${timestamp}] [${level.toUpperCase()}]`;
};

const logger = {
  debug: (...args: unknown[]): void => {
    if (typeof args[0] === 'string') {
      console.debug(`${formatPrefix('debug')} ${args[0]}`, ...args.slice(1));
    } else {
      console.debug(formatPrefix('debug'), ...args);
    }
  },

  info: (...args: unknown[]): void => {
    if (typeof args[0] === 'string') {
      console.info(`${formatPrefix('info')} ${args[0]}`, ...args.slice(1));
    } else {
      console.info(formatPrefix('info'), ...args);
    }
  },

  warn: (...args: unknown[]): void => {
    if (typeof args[0] === 'string') {
      console.warn(`${formatPrefix('warn')} ${args[0]}`, ...args.slice(1));
    } else {
      console.warn(formatPrefix('warn'), ...args);
    }
  },

  error: (...args: unknown[]): void => {
    if (typeof args[0] === 'string') {
      console.error(`${formatPrefix('error')} ${args[0]}`, ...args.slice(1));
    } else {
      console.error(formatPrefix('error'), ...args);
    }
  },

  success: (...args: unknown[]): void => {
    if (typeof args[0] === 'string') {
      console.info(`${formatPrefix('success')} ${args[0]}`, ...args.slice(1));
    } else {
      console.info(formatPrefix('success'), ...args);
    }
  },

  log: ({ level, args, meta }: LogWithMeta): void => {
    const allArgs = meta ? [...args, meta] : args;
    switch (level) {
      case 'debug':
        logger.debug(...allArgs);
        break;
      case 'info':
        logger.info(...allArgs);
        break;
      case 'warn':
        logger.warn(...allArgs);
        break;
      case 'error':
        logger.error(...allArgs);
        break;
      case 'success':
        logger.success(...allArgs);
        break;
      default:
        console.log(formatPrefix(level), ...allArgs);
    }
  },
};

export { logger };
export default logger;
