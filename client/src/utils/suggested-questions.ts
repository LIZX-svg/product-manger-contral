import type { ConceptCard } from '@/api/concepts';

export interface SuggestedQuestion {
  id: string;
  text: string;
  category: 'evidence' | 'process' | 'consumer' | 'cost' | 'compliance';
}

const CATEGORY_LABELS: Record<SuggestedQuestion['category'], string> = {
  evidence: '功效/证据',
  process: '工艺稳定',
  consumer: '人群/复购',
  cost: '成本/毛利',
  compliance: '合规/宣称',
};

export function getSuggestedQuestionCategoryLabel(
  category: SuggestedQuestion['category'],
): string {
  return CATEGORY_LABELS[category];
}

export function generateSuggestedQuestions(
  concept: ConceptCard,
): SuggestedQuestion[] {
  const questions: SuggestedQuestion[] = [];
  const {
    dimCategoryTags,
    dimProductSolution,
    dimEvidenceItems,
    dimKeyHypothesis,
    dimAlternativesAndSwitch,
    dimHealthTarget,
    dimRegulatoryCheck,
    targetAudience,
    channelAndPrice,
    name,
  } = concept;

  const base = dimProductSolution?.base || dimCategoryTags?.base || '该基底';
  const coreBenefit = dimProductSolution?.coreBenefit?.trim();
  const nutritionTarget = dimProductSolution?.nutritionTarget?.trim();
  const flavor = dimProductSolution?.flavor?.trim();
  const texture = dimProductSolution?.texture?.trim();
  const portion = dimProductSolution?.portion?.trim();
  const rdHypothesis = dimProductSolution?.rdHypothesis?.trim();
  const riskiest = dimKeyHypothesis?.riskiestHypothesis?.trim();
  const verifiedCount = dimEvidenceItems?.filter(
    (e: { verifyStatus?: string }) => e.verifyStatus === 'verified',
  ).length ?? 0;
  const totalEvidence = dimEvidenceItems?.length ?? 0;

  // 1. 功效/临床证据
  if (nutritionTarget || coreBenefit || dimHealthTarget) {
    const target = nutritionTarget || coreBenefit || '该功效';
    if (verifiedCount === 0) {
      questions.push({
        id: 'evidence-1',
        category: 'evidence',
        text: `${target}的功效是否有临床或人体试食数据支持？当前证据全部为待核验，核心功效是否有第三方机构的验证结论？`,
      });
    } else if (verifiedCount < totalEvidence) {
      questions.push({
        id: 'evidence-1',
        category: 'evidence',
        text: `${target}的核心功效已有 ${verifiedCount}/${totalEvidence} 条验证证据，是否有针对成品剂量的人体试食或临床数据？起效剂量与实际食用量是否匹配？`,
      });
    } else {
      questions.push({
        id: 'evidence-1',
        category: 'evidence',
        text: `${target}的功效证据虽充分，但是否有针对成品配方、实际食用剂量的验证？原料级证据能否外推到成品？`,
      });
    }
  } else {
    questions.push({
      id: 'evidence-1',
      category: 'evidence',
      text: `本品的核心利益点是否有可验证的消费者感知依据？（功效/营养目标待确认）`,
    });
  }

  // 2. 工艺稳定性
  if (rdHypothesis || texture || flavor || base) {
    const techPart = rdHypothesis
      ? rdHypothesis
      : `${base}为基底、${texture || '特定质地'}的口感`;
    questions.push({
      id: 'process-1',
      category: 'process',
      text: `${techPart}在量产工艺下能否稳定实现？${flavor ? `风味(${flavor})在货架期内是否稳定、是否会出现风味衰减或分层？` : '货架期内风味和质地稳定性如何？'}`,
    });
  } else {
    questions.push({
      id: 'process-1',
      category: 'process',
      text: `量产工艺下产品质地与风味能否稳定实现？货架期内是否会出现品质衰减？（基底/工艺待确认）`,
    });
  }

  // 3. 人群需求与复购
  if (targetAudience?.trim()) {
    questions.push({
      id: 'consumer-1',
      category: 'consumer',
      text: `目标人群(${targetAudience.trim().slice(0, 30)}…)是否有真实、持续的购买动因？首次购买后复购的驱动因素是什么？是尝鲜型还是刚需型？`,
    });
  } else {
    questions.push({
      id: 'consumer-1',
      category: 'consumer',
      text: `目标人群是否有真实、持续的购买动因？首次购买后复购的驱动因素是什么？（目标人群待确认）`,
    });
  }

  // 4. 成本/毛利（仅在有价格或规格信息时更具体）
  if (channelAndPrice?.trim() || portion) {
    const priceHint = channelAndPrice?.trim()
      ? `按「${channelAndPrice.trim().slice(0, 25)}…」的渠道价格`
      : '按预期价格带';
    questions.push({
      id: 'cost-1',
      category: 'cost',
      text: `${priceHint}测算，${base}基底+功效原料的单位成本能否支撑目标毛利？核心功效原料的采购成本和供应稳定性如何？`,
    });
  } else {
    questions.push({
      id: 'cost-1',
      category: 'cost',
      text: `${base}基底+功效原料的单位成本能否支撑目标毛利？核心功效原料的采购成本和供应稳定性如何？（价格/规格待确认）`,
    });
  }

  // 5. 合规宣称（当有功效宣称或健康目标时）
  if (nutritionTarget || dimHealthTarget || coreBenefit) {
    const regCheck = typeof dimRegulatoryCheck === 'object' && dimRegulatoryCheck !== null
      ? dimRegulatoryCheck
      : null;
    const claimStatus = regCheck?.overallStatus;
    const hasClaimIssues =
      regCheck?.claims?.some((c: { status: string }) => c.status === 'needs_attention') ??
        false;
    if (claimStatus === 'issues_found' || hasClaimIssues) {
      questions.push({
        id: 'compliance-1',
        category: 'compliance',
        text: `法规预核验已发现关注点：${nutritionTarget || coreBenefit}的功效宣称是否符合普通食品/保健食品的宣称边界？是否需要做蓝帽子或新资源食品申报？`,
      });
    } else {
      questions.push({
        id: 'compliance-1',
        category: 'compliance',
        text: `${nutritionTarget || coreBenefit || '本品'}的功效宣称是否符合普通食品宣称边界？是否涉及保健功能、疾病预防治疗等敏感宣称？标签文案能否通过合规审查？`,
      });
    }
  }

  // 6. 替代/竞争（当有替代对象时）
  const altObj = typeof dimAlternativesAndSwitch === 'object' && dimAlternativesAndSwitch !== null
    ? dimAlternativesAndSwitch
    : null;
  if (altObj?.alternatives?.productName) {
    const alt = altObj.alternatives;
    if (!alt.switchReasonVerified) {
      questions.push({
        id: 'consumer-2',
        category: 'consumer',
        text: `消费者是否真的愿意从「${alt.productName}」切换到本品？换购理由目前未验证，真实迁移成本和意愿如何？`,
      });
    }
  }

  // 7. 最冒险假设（如果有明确的关键假设）
  if (riskiest) {
    questions.push({
      id: 'evidence-2',
      category: 'evidence',
      text: `最冒险假设「${riskiest.slice(0, 40)}${riskiest.length > 40 ? '…' : ''}」如何用最小成本证伪？什么结果会直接否定这个概念？`,
    });
  }

  // 去重 + 限制数量（2-4 条，按优先级取前 4 条）
  const seen = new Set<string>();
  const unique: SuggestedQuestion[] = [];
  for (const q of questions) {
    if (!seen.has(q.text)) {
      seen.add(q.text);
      unique.push(q);
      if (unique.length >= 4) break;
    }
  }

  // 保证至少 2 条
  if (unique.length < 2) {
    if (!unique.some((q) => q.category === 'consumer')) {
      unique.push({
        id: 'consumer-fallback',
        category: 'consumer',
        text: `「${name}」的目标消费者是谁？他们为什么会持续购买而不是一次性尝鲜？`,
      });
    }
    if (!unique.some((q) => q.category === 'evidence')) {
      unique.push({
        id: 'evidence-fallback',
        category: 'evidence',
        text: `本品的核心卖点是否有扎实的第三方证据支撑？还是主要依赖趋势推断？`,
      });
    }
  }

  return unique;
}

export function formatQuestionsAsText(selectedQuestions: string[]): string {
  return selectedQuestions
    .map((q, i) => `${i + 1}. ${q}`)
    .join('\n');
}
