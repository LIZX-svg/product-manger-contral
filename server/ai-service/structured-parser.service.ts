import { Injectable, Logger, BadRequestException } from '@nestjs/common';

import { AiService, type ChatContent } from './ai.service';
import { classifyPluginError, isPluginRateLimitError } from '../common/utils/plugin-error';

/**
 * 结构化解析服务 — 将非结构化文本解析为指定 JSON 结构
 * 替换原平台 CapabilityService 的 textToJson 类调用
 *
 * 实现方式：让 AI 按指定 schema 描述输出严格 JSON，
 * 失败直接抛异常（严禁返回假数据或 mock）。
 */
@Injectable()
export class StructuredParserService {
  private readonly logger = new Logger(StructuredParserService.name);

  constructor(private readonly aiService: AiService) {}

  /**
   * 把 text 按 schemaDescription 的约束解析为 JSON 对象。
   * schemaDescription: 对输出 JSON 结构的自然语言描述（字段、类型、含义）。
   * 失败抛异常；严禁返回假数据。
   */
  async parseToJson<T = Record<string, unknown>>(
    text: ChatContent,
    schemaDescription: string,
  ): Promise<T> {
    const systemMessage = `你是一个严格的结构化数据解析器。只输出符合要求的 JSON，不输出任何解释、markdown 代码块或多余文字。

输出必须严格遵循以下结构要求：
${schemaDescription}

规则：
- 只输出 JSON 对象本身，不要 \`\`\`json 包裹，不要前后文字
- 字段名和值必须严格符合上面的结构描述
- 如果输入信息不足，保持字段存在但值为空字符串或空数组，不要编造数据`;

    try {
      const result = await this.aiService.chatCompletion(text, systemMessage);
      const cleaned = this.extractJson(result);

      if (!cleaned) {
        throw new Error('AI 返回内容无法解析为 JSON');
      }

      try {
        return JSON.parse(cleaned) as T;
      } catch (parseErr: unknown) {
        this.logger.warn(
          `JSON 解析失败，原始内容前 300 字符：${result.slice(0, 300)}`,
        );
        throw new Error('AI 返回内容不是合法 JSON');
      }
    } catch (err: unknown) {
      if (err instanceof BadRequestException) throw err;
      const info = classifyPluginError(err);
      this.logger.error(`结构化解析失败：${info.message}`, info.rawMessage);
      if (isPluginRateLimitError(err)) {
        throw new BadRequestException(info.message);
      }
      throw new BadRequestException(`结构化解析失败：${info.message}`);
    }
  }

  private extractJson(text: string): string | null {
    const trimmed = text.trim();

    // 1. 直接是合法 JSON
    try {
      JSON.parse(trimmed);
      return trimmed;
    } catch {
      // continue
    }

    // 2. 去掉 markdown 代码块
    const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (codeBlockMatch) {
      return codeBlockMatch[1].trim();
    }

    // 3. 找最外层 { ... }
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      return trimmed.slice(firstBrace, lastBrace + 1);
    }

    return null;
  }
}
