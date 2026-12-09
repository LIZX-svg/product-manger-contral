import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';

import { BusinessException } from '../interfaces/exception.interface';
import {
  HTTP_STATUS_TO_RESPONSE_CODE_MAP,
  ResponseCode,
} from '../constants/api_response_code';
import type { ApiErrorResponse } from '../interfaces/api_response.interface';

// 全局异常过滤器，捕获所有未处理异常，统一返回 { error: { code, message, fieldErrors } } 格式
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (response.headersSent) {
      return;
    }

    let errorResponse: Omit<ApiErrorResponse, 'httpStatus'>;
    let httpStatus: HttpStatus;

    if (exception instanceof BusinessException) {
      httpStatus = exception.httpStatus;
      errorResponse = {
        error: {
          code: exception.code,
          message: exception.message,
          details: exception.details,
          fieldErrors: exception.fieldErrors,
          timestamp: Date.now(),
        },
      };
    } else if (exception instanceof HttpException) {
      httpStatus = exception.getStatus() as HttpStatus;
      const exceptionResponse = exception.getResponse();

      let fieldErrors: Record<string, string[]> | undefined;
      let message: string = exception.message;

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resp = exceptionResponse as Record<string, unknown>;
        if (resp.message) {
          if (Array.isArray(resp.message)) {
            fieldErrors = {
              _form: resp.message as string[],
            };
            message = '请求参数校验失败';
          } else if (typeof resp.message === 'string') {
            message = resp.message;
          }
        }
      }

      errorResponse = {
        error: {
          code:
            HTTP_STATUS_TO_RESPONSE_CODE_MAP[httpStatus] ||
            ResponseCode.INTERNAL_ERROR,
          message,
          fieldErrors,
          timestamp: Date.now(),
        },
      };
    } else if (
      typeof exception === 'object' &&
      exception !== null &&
      (exception as { code?: unknown }).code === '22P02'
    ) {
      // Postgres invalid_text_representation：参数与列类型不匹配
      httpStatus = HttpStatus.NOT_FOUND;
      errorResponse = {
        error: {
          code: ResponseCode.NOT_FOUND,
          message: '资源不存在',
          timestamp: Date.now(),
        },
      };
    } else {
      httpStatus = HttpStatus.INTERNAL_SERVER_ERROR;
      const error = exception as Error;
      errorResponse = {
        error: {
          code: ResponseCode.INTERNAL_ERROR,
          message: '服务器内部错误',
          stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
          cause: error.cause as string | undefined,
          timestamp: Date.now(),
        },
      };
    }

    response.status(httpStatus).json(errorResponse);
  }
}
