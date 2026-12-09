import { Injectable, Logger, BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import type { Readable } from 'node:stream';

import { classifyPluginError, isPluginRateLimitError } from '../common/utils/plugin-error';

export type ChatContent = string | Array<
  { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
>;

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: ChatContent;
}

const imageRequestLimitMessages: Readonly<Record<string, string>> = {
  credit_balance_exhausted: '工作台密钥所属的 OpenAI API 组织已无可用点数。请在 API 平台切到该组织查看账单余额。',
  organization_spend_limit_exceeded: '工作台密钥所属的 API 组织已达到月度支出上限。请查看组织限额。',
  project_spend_limit_exceeded: '工作台密钥所属的 API 项目已达到月度支出上限。请查看项目限额。',
  organization_usage_limit_exceeded: '工作台密钥所属的 API 组织已达到 OpenAI 核定的用量上限。请查看组织限额。',
};

interface ChatCompletionResponse {
  choices: Array<{
    message?: {
      content?: string;
    };
    delta?: {
      content?: string;
    };
  }>;
}

/**
 * 通用 AI 对话服务（基于 OpenAI 兼容 API）
 * 使用 axios 直接调用 /chat/completions 端点，替代 openai SDK
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private apiKey: string | undefined;
  private baseURL: string;
  private model: string;

  constructor(private configService: ConfigService) {
    this.apiKey = this.configService.get<string>('OPENAI_API_KEY');
    this.baseURL =
      this.configService.get<string>('OPENAI_BASE_URL') ||
      'https://api.openai.com/v1';
    this.model = this.configService.get<string>('OPENAI_MODEL') || 'gpt-4o-mini';
  }

  private ensureConfigured(): void {
    if (!this.apiKey) {
      throw new BadRequestException(
        'AI 服务未配置，请设置 OPENAI_API_KEY 环境变量',
      );
    }
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey?.trim());
  }

  /**
   * 单次对话补全，返回完整文本。
   * 失败直接抛异常（严禁返回假数据或 mock）。
   */
  async chatCompletion(
    userMessage: ChatContent,
    systemMessage: string = '你是一名专业的快消行业产品研究员，擅长新品概念生成与机会分析。请基于提供的信息给出专业、结构化的输出。',
  ): Promise<string> {
    this.ensureConfigured();

    const messages: ChatMessage[] = [
      { role: 'system', content: systemMessage },
      { role: 'user', content: userMessage },
    ];

    try {
      const response = await axios.post<ChatCompletionResponse>(
        `${this.baseURL}/chat/completions`,
        {
          model: this.model,
          messages,
          ...(!/^gpt-6(?:\.|-|$)/i.test(this.model) ? { temperature: 0.7 } : {}),
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 120_000,
        },
      );

      const content = response.data.choices[0]?.message?.content;
      if (!content) {
        throw new Error('AI 返回内容为空');
      }
      return content;
    } catch (err: unknown) {
      if (Array.isArray(userMessage) && axios.isAxiosError(err) && err.response?.status === 429) {
        const { code, type } = err.response.data?.error ?? {};
        const specific = typeof code === 'string' && Object.hasOwn(imageRequestLimitMessages, code)
          ? imageRequestLimitMessages[code] : undefined;
        const message = specific ?? (code === 'insufficient_quota' || type === 'insufficient_quota'
          ? '工作台的 API 请求受到配额或账单限制。请核对这把密钥所属的 API 组织和项目。'
          : '当前模型请求受限，请稍后重试图片识别。');
        this.logger.warn(message);
        throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
      }
      const info = classifyPluginError(err);
      this.logger.error(`AI chatCompletion 失败：${info.message}`, info.rawMessage);
      if (isPluginRateLimitError(err)) {
        throw new BadRequestException(info.message);
      }
      throw new BadRequestException(info.message);
    }
  }

  /**
   * 流式对话补全，按 SSE 解析后逐块 yield content 字段。
   * 失败直接抛异常。
   */
  async *chatCompletionStream(
    userMessage: string,
    systemMessage: string = '你是一名专业的快消行业产品研究员，擅长新品概念生成与机会分析。请基于提供的信息给出专业、结构化的输出。',
  ): AsyncGenerator<string, void, unknown> {
    this.ensureConfigured();

    const messages: ChatMessage[] = [
      { role: 'system', content: systemMessage },
      { role: 'user', content: userMessage },
    ];

    try {
      const response = await axios.post(
        `${this.baseURL}/chat/completions`,
        {
          model: this.model,
          messages,
          ...(!/^gpt-6(?:\.|-|$)/i.test(this.model) ? { temperature: 0.7 } : {}),
          stream: true,
        },
        {
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          responseType: 'stream',
          timeout: 120_000,
        },
      );

      const stream = response.data as Readable;
      let buffer = '';

      for await (const chunk of stream) {
        buffer += chunk.toString('utf-8');
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') return;

          try {
            const parsed = JSON.parse(data) as ChatCompletionResponse;
            const content = parsed.choices[0]?.delta?.content;
            if (content) {
              yield content;
            }
          } catch {
            // 忽略无法解析的 SSE 行
          }
        }
      }
    } catch (err: unknown) {
      const info = classifyPluginError(err);
      this.logger.error(`AI chatCompletionStream 失败：${info.message}`, info.rawMessage);
      if (isPluginRateLimitError(err)) {
        throw new BadRequestException(info.message);
      }
      throw new BadRequestException(info.message);
    }
  }
}
