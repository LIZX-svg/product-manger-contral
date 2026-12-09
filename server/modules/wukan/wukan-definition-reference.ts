import { randomUUID } from 'node:crypto';
import { definitionRows } from '@shared/wukan/analysis';
import type { WukanDefinitionItem, WukanDirection, WukanPackage } from '@shared/wukan/types';

const sourceName = '业务参考，待验证';

function hasRequirement(value: string | null | undefined) {
  return Boolean(value?.trim() && !/^(?:待补(?:充)?|待定|待确认|待验证|待核验|暂无(?:数据|资料)?|未披露|未知|[-—]+)[。！.]?$/.test(value.trim()));
}

export function fillDefinitionReferences(data: WukanPackage, direction: WukanDirection) {
  const rows = definitionRows(direction,data);
  const current = (id:WukanDefinitionItem['row_id']) => {
    const text=rows.find(row=>row.id===id)?.value;
    return hasRequirement(text)?text:undefined;
  };
  const name = direction.name;
  const audience = direction.position_people || direction.audience || '概念设定的目标人群';
  const productFormat = current('p.base.shape') ?? direction.one_liner;
  const pudding = /布丁/.test(name);
  const cheese = /奶酪/.test(name);
  const references: Record<WukanDefinitionItem['row_id'],string> = {
    'p.brand': '以“'+name+'”作为内部项目名，同时比较主品牌子系列与独立系列两种命名，预包装样稿使用占位，业务确认后定名。',
    'p.name': '暂用“'+name+'”作为测试名称，搭配品类描述验证消费者是否能理解产品形态。',
    'p.category': '按“'+(direction.product_category || data.project.category_label)+'”组织初筛样品和竞品，正式归类由产品定义确认。',
    'p.standard': '待配方、工艺和贮存方式确定后，由合规核定执行标准。优先核对产品归类、标签名称和储存说明。',
    'p.base.shape': '以当前产品说明为打样基础。先比较两种成形方式，记录拿取、分食或勺取时的完整性和操作便利。',
    'p.base.size': pudding ? '首轮按单杯 50 克和 70 克试样，比较饭后一次吃完的份量感。杯口尺寸兼顾勺取、封口和堆叠。'
      : /手撕/.test(name) ? '先打细条与宽条两档，比较单手拿取、撕裂完整性和一口份量，再确定长宽及单条净重。'
      : '按“'+productFormat+'”做小份与标准份两档，比较单次食用完成度和分食便利性，再确定模具尺寸及净重。',
    'p.base.texture': '以概念说明所描述的口感为目标，与现有替代品盲评。分别记录开封时与储存后口感。',
    'p.base.color': pudding ? '试样以自然乳白至浅乳黄色、凝乳色泽均匀为目标。记录离水、色差和开封后的外观。'
      : cheese ? '按原味奶酪的乳白至浅黄色打样。组合产品观察各组件分隔后的色泽与残屑，评估开封观感。'
      : '以主要原料和目标风味的自然色泽为对照，比较两个试样的均匀度，记录储存和开封后的色差。',
    'p.flavor.origin': '以概念主料的本味为第一轮风味原点，记录对照样品及可被消费者辨识的风味特征。',
    'p.flavor.taste': '先做本味与风味增强两档，与对应替代产品盲评，按偏好、余味和复食意愿取舍。',
    'p.pack.spec': pudding ? '先比较 2 杯组与 4 杯组的家庭分食便利和目标价格接受度。单杯与整组净重以试样称重为准。'
      : '先对比基础规格与家庭分享规格。记录单份净重、整包净重和件数口径，再对应渠道报价。',
    'p.pack.form': '用便于目标场景取用或分食的包装做样。复核开启、重复取用和堆叠运输的便利性。',
    'p.pack.material': pudding ? '以可热封杯体及配套封口膜作为候选，先验证成型工艺、封口强度、勺取和运输。按实际接触与贮存条件复核材料。'
      : '比较候选内包与外包的阻隔、密封、撕开和运输表现。食品接触适用性与实际贮存条件一起验证。',
    'p.pack.look': pudding ? '用浅乳色系搭配清楚的杯数标识和勺食示意做两版样稿，测试家庭分享用途是否一眼可读。'
      : '以品类名、规格和食用方式为包装设计重点，与现有货架产品并排检查辨识度和文字可读性。',
    'p.ingredients': '以概念说明中的主体原料建立首版配方清单。按打样记录原料比例和必要成分，量产前确认完整配料表。',
    'p.shelf_life': '按拟定贮存条件做货架期验证，跟踪微生物、感官和包装完整性。正式期限以实际产品试验结果定案。',
    'p.benefit': '以“'+(direction.differentiation || direction.one_liner)+'”为首轮卖点测试对象，与替代品比较选择理由。',
    'profit.retail_price': '收集首发渠道同规格常规价及促销价，取中位价为试价基准，向上、向下各测一档购买意愿。',
    'profit.margin': '用目标零售价下限做压力情境，按实际结算净收入和产品销售成本测单位毛利。结合渠道扣点后由业务确定门槛。',
    'profit.cost': pudding ? '分开测算乳基原料、杯体和封口膜、成组外包、制造损耗及实际贮运成本，按单杯和整组分别归集。'
      : '按原辅料、内外包材、制造损耗及实际贮运费用拆分。先用打样成本估一版，再用量产报价复算整件。',
    'profit.price_chain': '以目标零售价为起点倒推常规供货价、渠道费用和促销到手价。分别核算常销和促销场景的净收入及毛利。',
    'position.people': audience+'。先验证首要使用场景和购买决策者。',
    'position.market': '与目标消费场景的现有选择在同一货架或页面比较，验证改选理由和可接受价位。',
    'position.track': '围绕“'+productFormat+'”确定细分赛道，选可直接替代的产品作第一轮标杆。',
    'place.channel': '先在概念预定渠道验证上架和陈列条件，再用货架选择或小批试销判断是否扩大覆盖。',
    'promotion.claim': '围绕实际可体验的产品差异做内部卖点测试，验证消费者理解及样品体验后，由合规复核对外表述。',
    'promotion.content': '用开包、食用或分食的实际过程制作两版内部素材，测试用户能否理解产品差异和使用场景。',
  };
  let filled=0;
  for(const row of rows) {
    if (hasRequirement(row.value) || (row.item && (
      row.item.value==='' || ['confirmed','deferred','not_applicable','filled_pending_review'].includes(row.item.fill_status)
    ))) continue;
    const rowId=row.id as WukanDefinitionItem['row_id'];
    const design={value:'业务参考：'+references[rowId],fill_status:'draft' as const,design_basis:row.item?.design_basis || sourceName};
    if(row.item) Object.assign(row.item,design);
    else (direction.definition_items ??= []).push({definition_item_id:randomUUID(),row_id:rowId,...design});
    filled++;
  }
  return filled;
}
