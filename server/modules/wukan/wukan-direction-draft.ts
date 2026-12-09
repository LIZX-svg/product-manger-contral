import { randomUUID } from 'node:crypto';
import type { ConceptCard } from '@shared/api.interface';
import { readProductDefinition } from '@shared/product-definition';
import { wukanTemplates } from '@shared/wukan/analysis';
import type { WukanDefinitionItem, WukanDirection, WukanPrice } from '@shared/wukan/types';
import type { conceptCards } from '../../database/schema';

type Card = typeof conceptCards.$inferSelect;
type RowId = WukanDefinitionItem['row_id'];

const directionFields = {
  purpose: '战略目的',
  position_people: '人群定位',
  position_market: '市场定位',
  position_track: '赛道定位',
  purchase_hypothesis: '购买假设',
  validation_plan: '验证计划',
} as const;

const requiresQuote = new Set<RowId>([
  'p.brand', 'p.standard', 'p.shelf_life', 'profit.retail_price', 'profit.margin', 'profit.cost', 'profit.price_chain',
]);

export const directionOutputSpec =
  '另外输出 direction 对象，按概念卡和五看草稿撰写以下字段，每项简明：'+ JSON.stringify(directionFields) + '。'
  +'输出 definition 对象。按以下行号给出适用于该概念的具体要求，值为 { "value": "设计建议", "sourceQuote": "概念卡产品原文片段" }：'
  +wukanTemplates.rows.map(row => row.id+'='+[row.element,row.sub].filter(Boolean).join(' ')).join('、')+'。'
  +'规格、形态、质构、定位等可根据已有方案提出可执行的待验证设计，注明比较或打样方法。避免只填待补或待确认。'
  +'品牌、产品标准、保质期、零售价、毛利、成本、价盘仅在概念卡明确写有该概念的要求时输出，并提供逐字 sourceQuote。'
  +'不能把竞品品牌、价格或货架数据当成该概念的要求，不得补造克重、售价、成本或合规结论。';

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : {};
}

function detail(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const text = value.trim();
    if (text && !/^(?:待补(?:充|数据|证据)?|待定|待确认|待核验|待验证|尚未(?:确认|披露)|暂无(?:数据|资料|证据)?|未(?:定|披露|知)|未知|无|N\/A|[-—/]+)[。！.]?$/i.test(text)) {
      return text.slice(0, 1600);
    }
  }
}

function singlePackSpec(specifications: string[]) {
  const pattern = /(?<weight>\d+(?:\.\d+)?)\s*(?<unit>kg|g|千克|公斤|克)\s*[/／]\s*(?<pack>[袋盒包瓶杯罐])(?!\s*[xX×*])/gi;
  const matches = specifications.flatMap(spec => [...spec.matchAll(pattern)]).flatMap(match => {
    const grams = Number(match.groups?.weight);
    if (!Number.isFinite(grams) || grams <= 0) return [];
    const unit = /^(kg|千克|公斤)$/i.test(match.groups!.unit) ? 'kg' as const : 'g' as const;
    return [{weight: grams, unit, pack: match.groups!.pack}];
  });
  const distinct = new Map(matches.map(match => [JSON.stringify(match), match]));
  return distinct.size === 1 ? [...distinct.values()][0] : undefined;
}

function packPrice(offers: string[], spec: ReturnType<typeof singlePackSpec>) {
  const quotePattern = /(?<low>\d+(?:\.\d+)?)\s*(?:[-–—~～至到]\s*(?<high>\d+(?:\.\d+)?)\s*)?元\s*[/／]\s*(?<unit>[袋盒包瓶杯罐])(?=[^\p{L}\p{N}]|$)/gu;
  const amounts = offers.flatMap(source => [...source.matchAll(quotePattern)]);
  const distinct = new Map(amounts.map(match => [JSON.stringify(match.groups), match]));
  if (distinct.size !== 1) return undefined;
  const quote = [...distinct.values()][0];
  const amount = quote.groups!;
  const low = Number(amount.low), high = amount.high ? Number(amount.high) : undefined;
  if (!Number.isFinite(low) || (high != null && (!Number.isFinite(high) || high < low))) return undefined;

  const price: WukanPrice = {
    currency:'CNY', price_type:'target', sku_or_spec: amount.unit+'装',
    ...(high == null ? {amount:low} : {amount_min:low,amount_max:high}),
  };
  if (spec?.pack === amount.unit) {
    price.net_weight = spec.weight;
    price.net_weight_unit = spec.unit;
    price.weight_basis = 'whole_pack';
    price.sku_or_spec = spec.weight+spec.unit+'/'+spec.pack;
  }
  return { price, original: quote[0] };
}

export function applyGeneratedDirection(direction: WukanDirection, card: Card, directionOutput: unknown, definitionOutput: unknown) {
  const proposed = record(directionOutput);
  const definitions = record(definitionOutput);
  const candidate = (card.generationQuality as ConceptCard['generationQuality'])?.research?.candidate;
  const tags = card.dimCategoryTags as ConceptCard['dimCategoryTags'];
  const solution = card.dimProductSolution as ConceptCard['dimProductSolution'];
  const hypotheses = card.dimKeyHypothesis as ConceptCard['dimKeyHypothesis'];
  const legacy = readProductDefinition(solution?.definition);

  direction.product_name = card.name;
  direction.purpose = detail(proposed.purpose, card.weilongFit, candidate?.entry, card.combinationLogic);
  direction.position_people = detail(card.targetAudience, proposed.position_people);
  const difference = detail(card.differentiation);
  direction.position_market = detail(proposed.position_market, difference && card.category+' · '+difference);
  direction.position_track = detail(proposed.position_track, candidate?.segment, tags?.mainCategory, card.category);
  direction.purchase_hypothesis = detail(candidate?.purchase, proposed.purchase_hypothesis);
  direction.validation_plan = detail(hypotheses?.lowCostValidation, candidate?.test, proposed.validation_plan);
  direction.benefit_hypothesis = detail(legacy['产品/宣称（卖点）']?.design, solution?.coreBenefit, card.differentiation);

  const offers = [card.channelAndPrice, candidate?.entry, card.oneLiner].filter((text):text is string=>typeof text==='string');
  const specs = [legacy['包装/规格及材质']?.design ?? '', detail(solution?.portion) ?? '', ...offers];
  const spec = singlePackSpec(specs);
  const offer = packPrice(offers, spec);
  const price = offer?.price;
  if (price) direction.price_options = [price];

  const productText = [...specs, ...Object.values(legacy).map(row=>row.design), card.productBase].filter(Boolean);
  const direct: Partial<Record<RowId,string | null>> = {
    'p.base.shape': detail(legacy['胚体/形状']?.design),
    'p.base.texture': detail(legacy['胚体/质构']?.design, solution?.texture),
    'p.base.color': detail(legacy['胚体/外观']?.design),
    'p.flavor.origin': detail(legacy['风味1/原点']?.design),
    'p.flavor.taste': detail(legacy['风味1/口味']?.design, solution?.flavor),
    'p.pack.spec': spec ? spec.weight+spec.unit+'/'+spec.pack : detail(solution?.portion),
    'profit.retail_price': offer?.original,
  };

  const directionRows = new Set(['p.name','p.category','p.benefit','position.people','position.market','position.track']);
  direction.definition_items = wukanTemplates.rows.flatMap((row): WukanDefinitionItem[] => {
    if (directionRows.has(row.id)) return [];
    const rowId = row.id as RowId;
    const suggestion = record(definitions[rowId]);
    const sourceQuote = detail(suggestion.sourceQuote);
    const hasQuote = Boolean(sourceQuote && productText.some(text => text.includes(sourceQuote)));
    const fromCard = detail(direct[rowId]);
    const suggested = requiresQuote.has(rowId) ? (hasQuote ? sourceQuote : undefined) : detail(suggestion.value);
    const value = fromCard ?? suggested;
    if (!value) return [];
    const designBasis = fromCard || requiresQuote.has(rowId) ? '来源概念卡'
      : '五看研究生成建议，待核验';
    return [{definition_item_id:randomUUID(),row_id:rowId,value,design_basis:designBasis,fill_status:'draft'}];
  });
}
