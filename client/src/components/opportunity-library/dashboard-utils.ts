import { foodEditorialSection } from '@shared/food-editorial-sections';
import type { IntelligenceSource, IntelligenceCheckRun } from '@shared/api.interface';

export const sourceTypeLabels: Record<string, string> = {
  industry_media: '行业媒体', commercial_database: '商业数据库',
  company_press_release_platform: '企业发布平台', professional_association: '专业协会',
  regulatory: '监管机构', official: '官方机构', other: '其他来源',
};
export const methodLabels: Record<string, string> = { rss: 'RSS 订阅', html_list: '网页采集', manual: '手动维护' };
export const contentScopeLabels: Record<string, string> = { food_industry_news: '食品行业资讯' };
export const sourceStatusLabels: Record<string, string> = {
  active: '已启用', paused: '已暂停', deprecated: '已停用', abandoned: '已停用', deleted: '已移除', draft: '待完善',
};
export const technicalLabels: Record<string, string> = {
  unknown: '未测试', ok: '可连接', rate_limited: '访问限流', forbidden: '访问受限',
  not_found: '地址无效', parse_error: '解析异常', extraction_failed: '内容提取失败', unreachable: '连接失败',
};
export const deploymentLabels: Record<string, string> = {
  pending_review: '待评审', in_review: '评审中', approved: '已通过', partially_enabled: '部分通过', rejected: '未通过', deprecated: '已停用',
};
export const scopeLabels: Record<string, string> = {
  none: '未确认', directory_only: '仅来源目录', metadata_only: '标题与链接', summary_only: '公开摘要',
  full_text_permitted: '已许可全文', ai_training_permitted: '已许可 AI 使用',
};
export const runLabels: Record<string, string> = {
  running: '检查中', success: '检查完成', success_with_additions: '检查完成·有新增',
  success_no_additions: '检查完成·无新增', partial_failure: '部分检查失败', failed: '检查失败', no_auto_sources: '暂无可采集来源',
};

export function formatDate(value: string | null | undefined, withTime = true): string {
  if (!value) return '尚无记录';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '日期待核查';
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: false } as const : {}),
  }).format(date);
  return parts.replaceAll('/', '-');
}

export function safeUrl(value: string | null | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  try {
    const url = new URL(value.trim());
    return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined;
  } catch { return undefined; }
}

export function errorMessage(error: unknown, fallback = '操作失败，请稍后重试'): string {
  const e = error as { code?: string; response?: { data?: { error?: { message?: string; fieldErrors?: Record<string, string[]> }; message?: string | string[] } }; message?: string };
  const payload = e.response?.data;
  const fields = payload?.error?.fieldErrors;
  if (fields) return Object.values(fields).flat().join('；');
  const text = payload?.error?.message || payload?.message;
  if (Array.isArray(text)) return text.join('；');
  if (typeof text === 'string') return text;
  if (e.code === 'ECONNABORTED') return '等待时间较长，请先查看运行状态，避免重复提交。';
  return fallback;
}

export function hasCollectorConfig(source: IntelligenceSource): boolean {
  if (source.accessMethod === 'rss') return Boolean(source.feedUrl || source.accessConfig?.feed_url);
  if (source.accessMethod === 'html_list') {
    if (foodEditorialSection(source.sourceId)) return true;
    if (['foodtalks_cn', 'candyindustry_com', 'ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', 'sialparis_sectoral_innovations'].includes(source.sourceId)) return true;
    const selector = source.htmlSelector;
    return Boolean((source.pageUrl || source.listUrl || source.accessConfig?.page_url) && selector?.itemSelector && selector.titleSelector && selector.linkSelector);
  }
  return false;
}

export function coverageSummary(sources: IntelligenceSource[], latest?: IntelligenceCheckRun | null) {
  const visible = sources.filter(s => s.status !== 'deleted');
  const manual = visible.filter(s => s.accessMethod === 'manual').length;
  const currentAuto = visible.filter(s => s.status === 'active' && s.accessMethod !== 'manual');
  return {
    total: visible.length, manual,
    automatic: currentAuto.length,
    checked: latest?.sourceCountSuccess ?? null,
    checkedTotal: latest ? Math.max(0, latest.sourceCountTotal - (latest.sourceCountManual || 0)) : currentAuto.length,
    unadapted: latest?.sourceCountUnadapted ?? currentAuto.filter(s => !hasCollectorConfig(s)).length,
    failed: latest?.sourceCountFailed ?? null,
  };
}
