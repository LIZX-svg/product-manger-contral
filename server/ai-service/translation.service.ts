import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { join } from 'node:path';

import { AiService } from './ai.service';
import { classifyPluginError, isPluginRateLimitError } from '../common/utils/plugin-error';

const local = require(join(process.cwd(), 'tools', 'opportunity-local-translation.cjs')) as {
  ready(language?: string): boolean;
  translate(text: string, language: string): Promise<string>;
};

/**
 * 翻译服务 — 英文 → 中文
 * 替换原平台 industry_news_english_to_chinese_translator_1 插件
 *
 * 失败直接抛异常；严禁返回原文或假数据。
 */
@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);
  private readonly CHINESE_CHAR_RE = /[\u4e00-\u9fa5]/g;

  constructor(private readonly aiService: AiService) {}

  isConfigured(): boolean {
    return local.ready() || this.aiService.isConfigured();
  }

  assertConfigured(): void {
    if (!this.isConfigured()) {
      throw new BadRequestException('翻译服务尚未配置，请安装本地翻译模型或启用 AI 服务。');
    }
  }

  /** Determine the language of the prose, ignoring source names and numbers. */
  foreignLanguage(text: string, hint?: string): string | null {
    if (!text?.trim()) return null;
    const scripts = [
      ['ja', /[\p{Script=Hiragana}\p{Script=Katakana}]/u],
      ['ko', /\p{Script=Hangul}/u], ['th', /\p{Script=Thai}/u],
      ['ru', /\p{Script=Cyrillic}/u], ['ar', /\p{Script=Arabic}/u],
      ['hi', /\p{Script=Devanagari}/u],
    ] as const;
    const han = (text.match(/\p{Script=Han}/gu) ?? []).length;
    const letters = (text.match(/\p{L}/gu) ?? []).length;
    for (const [lang, re] of scripts) if (re.test(text)) return lang;
    if (han >= letters * 0.30 || letters < 3) return null;
    const lang = hint?.toLowerCase().split(/[-_,/\s]/)[0];
    return lang && /^(en|ja|ko|fr|de|es|pt|id|ms|it|vi|nl|tr|pl|ru|ar|hi|th)$/.test(lang) ? lang : 'en';
  }

  async translateArticleField(text: string, language: string, sourceName: string): Promise<string> {
    const cleaned = text.replace(/&#(x[0-9a-f]+|\d+);/gi, (entity, value: string) => {
      const code = value[0].toLowerCase() === 'x' ? parseInt(value.slice(1), 16) : Number(value);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : entity;
    }).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ');
    const segments = sourceName ? cleaned.split(sourceName) : [cleaned];
    for (const [i, segment] of segments.entries()) {
      const content = segment.trim();
      if (!this.foreignLanguage(content, language)) continue;
      const translated = local.ready(language) ? await local.translate(content, language) : await this.translateToChinese(content);
      if (!/\p{Script=Han}/u.test(translated)) throw new Error('未返回有效中文译文');
      if (translated === content) throw new Error('翻译结果与外文原文相同，稍后重试');
      segments[i] = segment.replace(content, () => translated);
    }
    return segments.join(sourceName);
  }

  /**
   * 翻译单段文本（英文 → 中文）。
   * 输入为空直接返回；非英文也直接返回。
   */
  async translateToChinese(text: string): Promise<string> {
    if (!text || text.trim().length === 0) {
      return text;
    }

    const systemMessage =
      '你是一名专业的快消行业翻译专家。请将以下外文准确、流畅地翻译为中文，保留网站名称、品牌、数字、日期、计量单位和专业术语。只输出翻译结果，不添加解释或事实。';

    try {
      const translated = await this.aiService.chatCompletion(text, systemMessage);
      const result = translated.trim();
      if (!result) {
        throw new Error('翻译结果为空');
      }
      return result;
    } catch (err: unknown) {
      if (err instanceof BadRequestException) throw err;
      const info = classifyPluginError(err);
      this.logger.error(`翻译失败：${info.message}`, info.rawMessage);
      if (isPluginRateLimitError(err)) {
        throw new BadRequestException(info.message);
      }
      throw new BadRequestException(`翻译失败：${info.message}`);
    }
  }

  /**
   * 批量翻译，串行调用避免额度/限流问题。
   * 某条失败会抛出异常，由调用方决定降级策略。
   */
  async translateBatch(texts: string[]): Promise<string[]> {
    const results: string[] = [];
    for (let i = 0; i < texts.length; i += 1) {
      const text = texts[i];
      if (text === undefined) {
        results.push('');
        continue;
      }
      try {
        const translated = await this.translateToChinese(text);
        results.push(translated);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error(`批量翻译第 ${i + 1}/${texts.length} 条失败: ${message}`);
        throw err;
      }
    }
    return results;
  }

  /** 判断文本是否为英文：中文字符占比 < 10% 视为英文。 */
  isEnglish(text: string): boolean {
    if (!text || text.length === 0) return false;
    const chineseChars = text.match(this.CHINESE_CHAR_RE);
    const chineseCount = chineseChars ? chineseChars.length : 0;
    const ratio = chineseCount / text.length;
    return ratio < 0.1;
  }

  /** 判断文本是否以外文为主：中文字符占比 < 40% 视为需要翻译。 */
  isMostlyNonChinese(text: string): boolean {
    if (!text || text.length === 0) return false;
    const chineseChars = text.match(this.CHINESE_CHAR_RE);
    const chineseCount = chineseChars ? chineseChars.length : 0;
    const ratio = chineseCount / text.length;
    return ratio < 0.4;
  }
}
