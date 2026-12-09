import templates from './templates.json';
import type { WukanBenchmark, WukanDirection, WukanGap, WukanMetric, WukanPackage, WukanPrice } from './types';

export const wukanTemplates = templates;
export const stages = ['exploration', 'concept_screening', 'deep_research', 'product_validation'] as const;
export const stageLabels = { exploration:'机会探索', concept_screening:'概念初筛', deep_research:'专项深研', product_validation:'产品验证' };
export const stateLabels: Record<string, string> = {
  pending:'待补', draft:'草稿', confirmed:'已确认', missing:'待补', in_progress:'进行中',
  filled_pending_review:'已回填待复核', deferred:'延期', not_applicable:'不适用', closed_unresolved:'关闭但未核实',
  verified:'已核验', reported:'原文转述', estimated:'估算', unverified:'待核验',
  fact:'事实', inference:'推断', hypothesis:'假设', supports:'支持', partial:'部分支持', contradicts:'反证',
  actual:'实际值', forecast:'预测', target:'目标', survey_intent:'调查意向', estimate:'估算',
  proceed_validation:'继续验证', more_evidence:'补证', adjust:'调整', hold:'暂缓',
  researching:'研究中', review_pending:'待评审', deep_research:'专项深研', completed:'已完成', on_hold:'暂缓', archived:'已归档',
};

export function pricePer100g(price: WukanPrice) {
  const pack = price.weight_basis === 'one_unit' ? price.units_per_pack : price.weight_basis === 'whole_pack' ? 1 : null;
  const grams = pack && price.net_weight && price.net_weight_unit ? (price.net_weight_unit === 'kg' ? price.net_weight * 1000 : price.net_weight) * pack : null;
  const calc = (value?: number | null) => grams && value != null ? value * 100 / grams : null;
  const value = calc(price.amount), min = calc(price.amount_min), max = calc(price.amount_max);
  const observed = [value, min, max].filter(v => v !== null);
  const outsideTarget = observed.some(amount =>
    (price.target_per_100g_min != null && amount < price.target_per_100g_min - 1e-9)
    || (price.target_per_100g_max != null && amount > price.target_per_100g_max + 1e-9));
  return { value, min, max, outsideTarget };
}

export function metricScope(metric: WukanMetric) {
  return JSON.stringify([metric.name.trim(), metric.unit.trim(), metric.metric_kind, metric.category_scope ?? '', metric.market ?? '',
    metric.channel_scope ?? '', metric.period_applicable, metric.period_start ?? '',
    metric.period_end ?? '', metric.period_label ?? '', metric.comparison_period ?? '', metric.survey_id ?? '', metric.question_id ?? '',
    metric.direction_id ?? '', metric.benchmark_id ?? '', metric.denominator_definition ?? '']);
}

export function metricValue(metric: WukanMetric) {
  return JSON.stringify([metric.value ?? null, metric.value_min ?? null, metric.value_max ?? null, metric.numerator ?? null, metric.denominator ?? null]);
}

export function definitionRows(direction: WukanDirection, data: WukanPackage, legacy: Record<string, { design: string }> = {}) {
  const direct: Record<string, string | null | undefined> = {
    'p.brand': direction.brand_name, 'p.name': direction.product_name, 'p.category': direction.product_category,
    'p.benefit': direction.benefit_hypothesis, 'position.people': direction.position_people,
    'position.market': direction.position_market, 'position.track': direction.position_track,
  };
  return templates.rows.map(row => {
    const item = direction.definition_items?.find(def => def.row_id === row.id);
    const history = templates.legacy.filter(entry => entry.target_row_ids.includes(row.id))
      .flatMap(entry => legacy[entry.existing]?.design ? [{ field: entry.existing, value: legacy[entry.existing].design }] : []);
    const sharedKey = row.id.replace('.', '_');
    const defaults = data.project.shared_design;
    const shared = typeof defaults?.[sharedKey] === 'string' ? defaults[sharedKey] as string : '';
    const value = item?.value ?? direct[row.id] ?? shared ?? '';
    const target = item?.definition_item_id ?? direction.direction_id;
    const gaps = data.gaps.filter(gap => gap.target_id === target && gap.field_key === row.id);
    return { ...row, item, value, inherited: !item?.value && !direct[row.id] && Boolean(shared), history, gaps,
      status: item?.fill_status ?? (value || history.length ? 'draft' : 'missing') };
  });
}

export function productMap(list: WukanBenchmark[], opts: { channel?: string; market?: string; dimension?: string; unit?: string; sampleThreshold?: number; currency?: string; priceType?: string } = {}) {
  const records = list.filter(x => (!opts.channel || x.channel === opts.channel) && (!opts.market || x.market === opts.market));
  const dimensions = new Set(['category','base','shape','texture','process','flavor','brand','market','channel']);
  const dimension = dimensions.has(opts.dimension ?? '') ? opts.dimension! : 'shape';
  const unit = ['product','observation'].includes(opts.unit ?? '') ? opts.unit! : 'sku';
  const resolved = new Map<string, Set<string>>();
  let unknownProduct = 0;
  for (const observation of records) {
    const key = unit === 'product' ? observation.product_key : unit === 'sku' ? observation.sku_key : observation.benchmark_id;
    if (!key) { unknownProduct++; continue; }
    const value = observation[dimension as keyof WukanBenchmark] as string | null | undefined;
    const set = resolved.get(key) ?? new Set<string>();
    if (value) set.add(value);
    resolved.set(key, set);
  }
  const counts = new Map<string,number>();
  for (const values of resolved.values()) {
    const label = values.size === 1 ? [...values][0] : values.size ? '存在多种观察' : '未披露';
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const channels = [...new Set(records.map(r=>r.channel).filter(Boolean))];
  const threshold = opts.sampleThreshold ?? (channels.length > 1 ? 30 : 10);
  const prices = records.filter(record=>record.price && (!opts.currency || record.price.currency === opts.currency) && (!opts.priceType || record.price.price_type === opts.priceType))
    .map(record=>({id:record.benchmark_id,name:record.product_name,currency:record.price!.currency,type:record.price!.price_type,date:record.price!.observed_date,...pricePer100g(record.price!)}));
  if (opts.currency && opts.priceType) prices.sort((a,b)=>(a.value ?? a.min ?? Infinity)-(b.value ?? b.min ?? Infinity));
  return { unit, size:resolved.size, skuCount:new Set(records.map(r=>r.sku_key)).size, productCount:new Set(records.flatMap(r=>r.product_key?[r.product_key]:[])).size,
    observationCount:records.length, unknownProduct, channels, threshold, smallSample:new Set(records.map(r=>r.sku_key)).size < threshold, prices,
    distribution:[...counts].map(([label,count])=>({label,count,share: resolved.size ? count / resolved.size : null})) };
}

export function completeness(data: WukanPackage, stage = data.project.stage) {
  const nonCounted = (gap: WukanGap) => ['deferred','not_applicable'].includes(gap.status) && Boolean(gap.reviewed_by && gap.defer_reason);
  const slots = (data.project.required_slots ?? []).filter(slot => slot.required && slot.required_stage === stage);
  const active = slots.filter(s => (s.applicable || !s.reviewed_by || !s.defer_reason) && !data.gaps.some(g => g.target_kind === s.target_kind && g.target_id === s.target_id && g.field_key === s.field_key && nonCounted(g)));
  const done = active.filter(s => data.gaps.some(g => g.target_kind === s.target_kind && g.target_id === s.target_id && g.field_key === s.field_key && g.status === 'confirmed' && g.reviewed_by)
    || (s.target_kind === 'definition_item' && data.directions.some(d => d.definition_items?.some(i => i.definition_item_id === s.target_id && i.row_id === s.field_key && i.fill_status === 'confirmed'))));
  const missing = active.filter(s => !done.includes(s));
  const blockers = data.gaps.filter(g => g.required_stage === stage && g.blocking && g.status !== 'confirmed' && !nonCounted(g));
  return { required:active.length, filled:done.length, ratio:active.length ? done.length / active.length : null,
    exploratory:active.length > 0 && missing.length > active.length/2, missing, blocked:Boolean(blockers.length || missing.some(s=>s.blocking)), blockers };
}

export function findingHeading(data: WukanPackage, findingId: string, heading: string) {
  const sources = data.project.scope?.concept_finding_sources as Record<string, string> | undefined;
  return sources?.[findingId] ? heading.replace(/\s*·\s*概念卡带入$/u, '') : heading;
}

export function findingSummary(data: WukanPackage) {
  return data.findings.map(finding => ({
    finding: { ...finding, heading: findingHeading(data, finding.finding_id, finding.heading) },
    links: data.evidence_links.filter(link => link.target_kind === 'finding' && link.target_id === finding.finding_id)
      .map(link => ({ ...link, evidence:data.evidence_refs.find(item => item.evidence_id === link.evidence_id) })),
    metrics: data.metrics.filter(metric => finding.metric_ids?.includes(metric.metric_id)),
    gaps: data.gaps.filter(gap => gap.target_kind === 'finding' && gap.target_id === finding.finding_id),
  }));
}
