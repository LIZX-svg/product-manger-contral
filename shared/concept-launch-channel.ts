interface LaunchChannelConcept {
  dimAlternativesAndSwitch?: unknown;
  generationQuality?: { sectionNotes?: { launchChannel?: string; launchChannelNote?: string } } | null;
  channel?: string;
  channelAndPrice?: string;
  targetAudience?: string;
  scenarioAndTask?: string;
  scenario?: string;
  oneLiner?: string;
}

export function conceptLaunchChannel(concept: LaunchChannelConcept) {
  const notes = concept.generationQuality?.sectionNotes;
  if (notes?.launchChannel) return { value: notes.launchChannel, note: notes.launchChannelNote || '由人工填写' };
  const alternatives = concept.dimAlternativesAndSwitch as {
    domesticCompetitors?: string;
    domesticCompetitorSourceUrl?: string;
    domesticCompetitorDifference?: string;
    domesticCompetitorSimilarity?: string;
    globalBenchmark?: { sourceUrl?: string; difference?: string; mostSimilarPoint?: string; whatToLearn?: string } | null;
  } | null | undefined;
  const benchmark = alternatives?.globalBenchmark;
  const fallback = () => {
    const domesticPresent = Boolean(alternatives?.domesticCompetitors?.trim() && !/^(待补充|暂无|无)$/.test(alternatives.domesticCompetitors.trim()));
    const channelSource = domesticPresent ? alternatives?.domesticCompetitorSourceUrl : benchmark?.sourceUrl;
    const channels: [RegExp, string][] = [
      [/京东|\b(?:jd\.com|jingdong)\b/i, '京东'], [/天猫|\btmall\b/i, '天猫'], [/淘宝|\btaobao\b/i, '淘宝'],
      [/抖音|\bdouyin\b/i, '抖音'], [/小红书|\brednote\b/i, '小红书'], [/拼多多|\bpinduoduo\b/i, '拼多多'],
      [/Woolworths/i, 'Woolworths'], [/\bCostco\b/i, 'Costco'], [/\bWalmart\b|沃尔玛/i, '沃尔玛'],
      [/\bAmazon\b|亚马逊/i, '亚马逊'], [/便利店/i, '便利店'], [/华人超市/i, '华人超市'], [/商超|超市/i, '商超'], [/电商|线上渠道|线上销售|线上开售|网店/i, '电商平台'],
    ];
    const sourceText = domesticPresent ? [alternatives?.domesticCompetitorDifference, alternatives?.domesticCompetitorSimilarity, channelSource] : [benchmark?.difference, benchmark?.mostSimilarPoint, benchmark?.whatToLearn, channelSource];
    const find = (text: string) => channels.filter(([pattern]) => pattern.test(text)).map(([, name]) => name).filter((name, i, arr) => arr.indexOf(name) === i && !(name === '电商平台' && arr.some(x => ['京东', '天猫', '淘宝', '抖音', '拼多多', '亚马逊'].includes(x))));
    const based = find(sourceText.filter(Boolean).join(' '));
    if (based.length) return { value: based.join('、'), note: `根据${domesticPresent ? '国内竞品' : '全球标杆'}资料中提到的销售渠道提出建议，实际首发渠道需确认。` };
    const legacy = find([concept.channel, concept.channelAndPrice].filter(Boolean).join(' '));
    if (legacy.length) return { value: legacy.join('、'), note: '根据该概念已保存的渠道方案提出建议；与竞品的渠道对应关系尚需确认。' };
    const context = [concept.targetAudience, concept.scenarioAndTask, concept.scenario, concept.oneLiner].filter(Boolean).join(' ');
    if (/海外|澳大利亚|澳洲|澳新/.test(context)) return { value: '华人超市、当地电商平台', note: '根据目标市场提出初步渠道假设；竞品渠道及当地上架条件仍需核实。' };
    return { value: '电商平台、线下商超', note: '根据食品消费场景提出初步渠道假设；竞品渠道和实际首发方案仍需核实。' };
  };
  const recommendation = fallback();
  return { value: recommendation.value, note: notes?.launchChannelNote || recommendation.note };
}
