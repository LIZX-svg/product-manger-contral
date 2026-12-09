import { conceptLaunchChannel } from '@shared/concept-launch-channel';
import { conceptSections, type ConceptSectionId } from '@shared/concept-sections';
import { ConceptSectionEditor } from '@/components/ConceptSectionEditor';
import { WukanGenerationDialog } from '@/pages/WukanPage/WukanGenerationDialog';
import { PRODUCT_DEFINITION_ROWS } from '@shared/product-definition';
import { BENCHMARK_DIMENSIONS, type BrandBasis } from '@shared/benchmark-comparison';
import { availabilitySummary, productDetailLink, cleanSalesText } from '@shared/benchmark-display';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ArrowLeft, Pencil } from 'lucide-react';
import { SCREENING_RESULT_LABELS } from '@shared/api.interface';
import { conceptsApi } from '@/api';
import type { ConceptCard } from '@/api/concepts';
import { logger } from '@/utils/logger';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { RegulatoryReview } from '@/api/concepts';
import {ResearchSummary,ResearchReview} from './ResearchReview';
import { DeleteConceptButton } from '@/components/DeleteConceptButton';
import OpportunityGraph from './OpportunityGraph';
import { countEvidenceLinks, recommendationLabel } from '@shared/concept-recommendation';

interface EvidenceItem {
  code: string;
  title: string;
  itemId?: string;
  sourceUrl?: string;
  publishDate?: string;
  sourceNature?: string;
  verifyStatus?: string;
  supportsClaim?: string;
  cannotClaim?: string;
}

const screeningLabels: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' }> = {
  deep_research: { label: SCREENING_RESULT_LABELS.deep_research, variant: 'default' },
  more_evidence: { label: '需补充证据', variant: 'secondary' },
  pending: { label: '待初筛', variant: 'outline' },
  hold: { label: '暂缓', variant: 'outline' },
};

function BrandSelection({ basis }: { basis?: BrandBasis }) {
  if (!basis || !basis.sourceUrl) return null;
  return <p className="text-sm">{basis.tier} · {basis.reason} <a className="text-primary underline" href={basis.sourceUrl} target="_blank" rel="noopener noreferrer">品牌依据</a></p>;
}

function DetailRow({ label, value }: { label: string; value?: string | null }) {
  return <div className="grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)] text-sm"><span className="text-muted-foreground">{label}</span><span className="whitespace-pre-line break-words">{value?.trim() || '待补充'}</span></div>;
}

function TagRow({ label, values }: { label: string; values?: string[] | null }) {
  const tags = Array.isArray(values) ? values.filter(value => typeof value === 'string' && value.trim()) : [];
  return <div className="grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)] text-sm"><span className="text-muted-foreground">{label}</span><div className="flex flex-wrap gap-2">{tags.length ? tags.map((value, index) => <Badge key={`${value}-${index}`} variant="secondary">{value}</Badge>) : <span>待补充</span>}</div></div>;
}

const ConceptDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [concept, setConcept] = useState<ConceptCard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [legal, setLegal] = useState<RegulatoryReview | null>(null);
  const [legalLoading, setLegalLoading] = useState(false);
  const [benchmarkState, setBenchmarkState] = useState<{ status: 'idle' | 'running' | 'failed'; error: string | null }>({ status: 'idle', error: null });
  const [statusOpen, setStatusOpen] = useState(false);
  const [researchOpen, setResearchOpen] = useState(false);
  const [status, setStatus] = useState<'deep_research' | 'more_evidence' | 'hold'>('more_evidence');
  const [editingSection, setEditingSection] = useState<ConceptSectionId | 'rename' | null>(null);
  const [saving, setSaving] = useState(false);
  const loadLegal = async (conceptId: string) => {
    setLegalLoading(true);
    try { setLegal(await conceptsApi.getRegulatoryReview(conceptId)); }
    catch { setLegal(null); }
    finally { setLegalLoading(false); }
  };
  const saveStatus = async () => {
    if (!concept || saving) return;
    if (status === 'deep_research') {
      setStatusOpen(false);
      setResearchOpen(true);
      return;
    }
    if (status === concept.screeningResult) return;
    setSaving(true);
    try {
      setConcept(await conceptsApi.updateScreeningDecision({ conceptId: concept.id, screeningResult: status }));
      setStatusOpen(false); toast.success('概念状态已更新');
    } catch (err: any) { toast.error(err?.response?.data?.message || '状态更新失败，请重试'); }
    finally { setSaving(false); }
  };

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await conceptsApi.getConcept(id);
        if (!cancelled) { setConcept(data); void loadLegal(id); }
      } catch (err) {
        logger.error('加载概念详情失败', err);
        if (!cancelled) setError('未找到该概念，可能已被删除');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let cancelled = false; let previous = '';
    const check = async () => {
      try {
        const next = await conceptsApi.getBenchmarkStatus(id);
        if (cancelled) return;
        setBenchmarkState(next);
        if (previous === 'running' && next.status !== 'running') {
          const updated = await conceptsApi.getConcept(id);
          if (!cancelled) setConcept(updated);
        }
        previous = next.status;
      } catch { /* 页面继续展示已保存的信息 */ }
    };
    void check(); const timer = window.setInterval(() => void check(), 5000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [id]);

  const startBenchmarkResearch = async () => {
    if (!id) return;
    try { await conceptsApi.startBenchmarkResearch(id); setBenchmarkState({ status: 'running', error: null }); toast.info('正在联网匹配产品'); }
    catch (err: any) { toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || '启动匹配失败，请稍后重试'); }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Spinner className="size-5 mr-2" />
        加载中…
      </div>
    );
  }

  if (error || !concept) {
    return (
      <div className="max-w-3xl mx-auto">
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {error ?? '未找到该概念'}
          </CardContent>
        </Card>
        <div className="mt-4">
          <Button variant="outline" onClick={() => navigate('/concepts')}>
            <ArrowLeft className="size-4" />
            返回概念池
          </Button>
        </div>
      </div>
    );
  }

  const evidence = (concept.dimEvidenceItems ?? []) as EvidenceItem[];
  const evidenceCount = concept.recommendationSourceCount ?? countEvidenceLinks(evidence);
  const screening = screeningLabels[concept.screeningResult || 'pending'] || screeningLabels.pending;
  const alternatives = typeof concept.dimAlternativesAndSwitch === 'object' ? concept.dimAlternativesAndSwitch : null;
  const benchmark = alternatives?.globalBenchmark;
  const channelRecommendation = conceptLaunchChannel(concept);
  const notes = concept.generationQuality?.sectionNotes;
  const editButton = (section: ConceptSectionId) => <Button type="button" size="sm" variant="outline"
    aria-label={`编辑${conceptSections[section].title}`} onClick={() => setEditingSection(section)}>编辑</Button>;
  const attractiveness = concept.dimInitialScreening?.attractiveness || undefined;
  const attractivenessText = ({ high: '高', medium: '中', low: '低' } as Record<string, string>)[String(attractiveness)] || (attractiveness == null ? '待评估' : String(attractiveness));

  const category = concept.dimCategoryTags;
  const product = concept.dimProductSolution;
  const existingDesign: Record<string, string | undefined> = {
    '产品/宣称（卖点）': product?.coreBenefit,
    '胚体/质构': product?.texture, '风味1/口味': product?.flavor, '包装/规格及材质': product?.portion,
  };
  const legacyFlavor = !product?.flavor && !product?.texture && !product?.portion ? concept.flavorTexturePortion : undefined;
  const extraFields = [
    { label: '产品方案补充', value: concept.productSolution },
    { label: '原有风味口感与规格', value: legacyFlavor ? undefined : concept.flavorTexturePortion },
    { label: '卫龙契合度', value: concept.weilongFit },
    { label: '差异化', value: concept.differentiation },
    { label: '风险红线与不确定性', value: concept.redLinesAndUncertainty },
    { label: '来源与核对日期', value: concept.sourcesAndCheckDate },
  ].filter(field => field.value?.trim());

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <Button variant="outline" size="icon" onClick={() => navigate(-1)} aria-label="返回">
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="secondary">{concept.category}</Badge>
            <Badge variant={screening.variant}>{screening.label}</Badge>
            <Badge variant="outline">{evidenceCount ? `推荐度：${recommendationLabel(evidenceCount)}（${evidenceCount} 条原文）` : '暂无推荐度'}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <h1 className="min-w-0 truncate text-[20px] font-semibold tracking-[-0.01em] text-foreground" title={concept.name}>
              {concept.name}
            </h1>
            <Button type="button" size="sm" variant="outline" className="shrink-0" aria-label="修改概念卡名称"
              onClick={() => setEditingSection('rename')}>
              <Pencil className="size-3.5" aria-hidden="true" />改名
            </Button>
          </div>
          <p className="text-sm text-muted-foreground truncate">{concept.oneLiner}</p>
        </div>
      </div>

      {concept.generationQuality?.research && <ResearchSummary research={concept.generationQuality.research} editAction={editButton('proposal')}/>}
      <div className="flex flex-wrap gap-2 mb-6">
        <Button onClick={() => { setStatus(concept.screeningResult === 'deep_research' || concept.screeningResult === 'hold' ? concept.screeningResult : 'more_evidence'); setStatusOpen(true); }}>更新状态</Button>
        <DeleteConceptButton id={concept.id} name={concept.name} disabled={saving} onDeleted={() => navigate('/concepts', { replace: true })} />
      </div>
      <Dialog open={statusOpen} onOpenChange={setStatusOpen}><DialogContent><DialogHeader><DialogTitle>更新概念卡状态</DialogTitle></DialogHeader>
        <div className="space-y-4 text-sm">
          <div>
            <label htmlFor="concept-screening-status" className="block">状态</label>
            <select id="concept-screening-status" className="mt-2 w-full rounded-md border bg-background p-2" value={status} onChange={e => setStatus(e.target.value as typeof status)}>
              <option value="deep_research">生成五看研究</option>
              <option value="more_evidence">需补充证据</option>
              <option value="hold">暂缓</option>
            </select>
          </div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setStatusOpen(false)}>取消</Button><Button disabled={saving || (status !== 'deep_research' && status === concept.screeningResult)} onClick={saveStatus}>{status === 'deep_research' ? '查看生成提示词' : '保存状态'}</Button></div>
        </div>
      </DialogContent></Dialog>
      {researchOpen&&<WukanGenerationDialog concept={concept} onClose={()=>setResearchOpen(false)}/>}
      {editingSection && <ConceptSectionEditor key={concept.id + editingSection} concept={concept} section={editingSection}
        onClose={() => setEditingSection(null)} onSaved={changed => {
          setConcept(changed);
          if (editingSection === 'rename' || editingSection === 'name' || editingSection === 'product') void loadLegal(changed.id);
        }} />}
      <div className="space-y-4">
        <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-[15px]">1 概念名称与一句话描述</CardTitle>{editButton('name')}</CardHeader><CardContent className="space-y-4"><DetailRow label="概念名称" value={concept.name} /><DetailRow label="一句话描述" value={concept.oneLiner} /></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-[15px]">2 产品定义</CardTitle>{editButton('product')}</CardHeader><CardContent className="space-y-4"><div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead><tr>
            <th scope="col" className="border-b p-2">维度</th>
            <th scope="col" className="border-b p-2">产品具体设计要素</th>
          </tr></thead>
          <tbody>{PRODUCT_DEFINITION_ROWS.map(([group, label]) => {
            const key = group + '/' + label;
            return <tr key={key} className="border-b">
              <th scope="row" className="p-2 align-top font-medium">{group} · {label}</th>
              <td className="p-2 align-top">{(product?.definition?.[key]?.design ?? existingDesign[key]) || '待确认'}</td>
            </tr>;
          })}</tbody>
        </table></div><details><summary className="cursor-pointer text-sm">产品标签与研发说明</summary><div className="mt-3 space-y-4"><TagRow label="主品类" values={[category?.mainCategory || concept.category].filter(Boolean)} /><TagRow label="基底" values={[(category?.base ?? concept.productBase) || ''].filter(Boolean)} /><TagRow label="营养属性" values={category?.nutritionAttributes} /><TagRow label="趋势背景" values={category?.trendBackgrounds} /><DetailRow label="产品基底" value={product?.base ?? concept.productBase} /><DetailRow label="风味" value={product?.flavor} /><DetailRow label="口感质地" value={product?.texture} /><DetailRow label="规格份量" value={product?.portion} /><DetailRow label="核心利益点" value={product?.coreBenefit} />{product?.nutritionTarget && product.nutritionTarget!=="待补充" && <DetailRow label="营养目标" value={product.nutritionTarget} />}<DetailRow label="研发假设" value={product?.rdHypothesis} />{legacyFlavor && <DetailRow label="历史风味口感与规格" value={legacyFlavor} />}</div></details></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-[15px]">3 目标人群与场景任务</CardTitle>{editButton('audience')}</CardHeader><CardContent className="space-y-4"><DetailRow label="目标人群" value={concept.targetAudience} /><DetailRow label="场景与消费任务" value={concept.scenarioAndTask || concept.scenario} /></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-[15px]">4 首发渠道</CardTitle>{editButton('channels')}</CardHeader><CardContent className="space-y-2"><DetailRow label="建议首发渠道" value={channelRecommendation.value} /><p className="text-xs text-muted-foreground">{channelRecommendation.note}</p></CardContent></Card>

        <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-[15px]">5 国内竞品、全球标杆与选择理由</CardTitle>{editButton('alternatives')}</CardHeader><CardContent className="space-y-3 text-sm">
          {concept.alternativesAndSwitch && <p className="leading-relaxed whitespace-pre-line">{concept.alternativesAndSwitch}</p>}
          {(alternatives?.domesticComparison || benchmark?.comparison) && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <caption className="pb-2 text-left font-medium">产品属性对照</caption>
            <thead><tr>{['维度', alternatives?.domesticCompetitors || '国内竞品', benchmark?.brandAndProduct || '全球标杆'].map((heading, i) => <th key={i} className="border-b p-2 align-top">{heading}</th>)}</tr></thead>
            <tbody>{BENCHMARK_DIMENSIONS.map(label => <tr key={label} className="border-b"><th className="whitespace-nowrap p-2 align-top">{label}</th><td className="p-2 align-top">{alternatives?.domesticComparison?.[label] || '暂无资料'}</td><td className="p-2 align-top">{benchmark?.comparison?.[label] || '暂无资料'}</td></tr>)}</tbody>
          </table></div>}
          <p><span className="text-muted-foreground">国内主要竞品：</span>{alternatives?.domesticCompetitors || '待补充'}</p>
          <BrandSelection basis={alternatives?.domesticBrandBasis} />
          {alternatives?.domesticCompetitorSimilarity && <p>相似卖点：{alternatives.domesticCompetitorSimilarity}</p>}
          {alternatives?.domesticCompetitorDifference && <p className="text-muted-foreground">差异与待核实：{alternatives.domesticCompetitorDifference}</p>}
          {alternatives?.domesticCompetitorSourceUrl && /^https?:\/\//i.test(alternatives.domesticCompetitorSourceUrl) && <a href={alternatives.domesticCompetitorSourceUrl} target="_blank" rel="noopener noreferrer" className="inline-block text-primary underline">查看国内竞品来源</a>}
          <p>上市及在售状态：{availabilitySummary(alternatives?.domesticLaunchStatus)} {productDetailLink(alternatives?.domesticStatusSourceUrl, alternatives?.domesticCompetitorSourceUrl) && <a href={productDetailLink(alternatives?.domesticStatusSourceUrl, alternatives?.domesticCompetitorSourceUrl)!} target="_blank" rel="noopener noreferrer" className="text-primary underline">商品详情</a>}</p>
          <p>上市或推广介绍：{alternatives?.domesticIntroUrl && /^https?:\/\//i.test(alternatives.domesticIntroUrl) ? <a href={alternatives.domesticIntroUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">查看产品介绍</a> : '尚未查到可核实的公开介绍'}</p>
          <p>公开销量或增长：{alternatives?.domesticSalesSourceUrl ? cleanSalesText(alternatives.domesticSalesInfo) || '未查到可核实数据' : '尚未查到可核实的公开数据'} {alternatives?.domesticSalesSourceUrl && /^https?:\/\//i.test(alternatives.domesticSalesSourceUrl) && <a href={alternatives.domesticSalesSourceUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">数据来源</a>}</p>
          <p><span className="text-muted-foreground">概念品优势：</span>{alternatives?.conceptAdvantage || '待补充'}</p>
          <p><span className="text-muted-foreground">消费者选择理由：</span>{(alternatives?.consumerChoiceReason ?? alternatives?.choiceReason) || '待补充'}</p>
          <div className="border-t pt-3"><p className="font-medium mb-2">全球标杆</p>{benchmark ? <><p>{benchmark.brandAndProduct || '待补充'}{benchmark.country ? ` · ${benchmark.country}` : ''}</p>{(benchmark.mostSimilarPoint ?? benchmark.whatToLearn) && <p className="mt-1 text-muted-foreground">相似卖点：{benchmark.mostSimilarPoint ?? benchmark.whatToLearn}</p>}{benchmark.difference && <p className="mt-1 text-muted-foreground">差异与待核实：{benchmark.difference}</p>}{benchmark.sourceUrl && /^https?:\/\//i.test(benchmark.sourceUrl) && <a href={benchmark.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-primary">查看来源</a>}</> : <p className="text-muted-foreground">待补充</p>}</div>
          <BrandSelection basis={benchmark?.brandBasis} />
          {benchmark && <div className="space-y-2"><p>上市及在售状态：{availabilitySummary(benchmark.launchStatus)} {productDetailLink(benchmark.statusSourceUrl, benchmark.sourceUrl) && <a href={productDetailLink(benchmark.statusSourceUrl, benchmark.sourceUrl)!} target="_blank" rel="noopener noreferrer" className="text-primary underline">商品详情</a>}</p><p>上市或推广介绍：{benchmark.introUrl && /^https?:\/\//i.test(benchmark.introUrl) ? <a href={benchmark.introUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">查看产品介绍</a> : '尚未查到可核实的公开介绍'}</p><p>公开销量或增长：{benchmark.salesSourceUrl && /^https?:\/\//i.test(benchmark.salesSourceUrl) ? cleanSalesText(benchmark.salesInfo) || '未查到可核实数据' : '尚未查到可核实的公开数据'} {benchmark.salesSourceUrl && /^https?:\/\//i.test(benchmark.salesSourceUrl) && <a href={benchmark.salesSourceUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">数据来源</a>}</p></div>}
          <div className="border-t pt-3 text-xs text-muted-foreground">匹配基于已检索的公开资料，产品信息及差异仍需人工核实。{benchmarkState.status === 'running' && <span className="ml-2">正在联网匹配…</span>}{benchmarkState.status === 'failed' && <p className="mt-1 text-amber-700">{benchmarkState.error || '匹配未完成，请重试'}</p>}<Button className="mt-2" size="sm" variant="outline" disabled={benchmarkState.status === 'running'} onClick={() => void startBenchmarkResearch()}>{benchmarkState.status === 'running' ? '匹配中…' : '重新检索竞品资料'}</Button></div>
        </CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-[15px]">6 关键假设与最小验证</CardTitle>{editButton('hypotheses')}</CardHeader><CardContent className="space-y-3 text-sm"><p><span className="text-muted-foreground">理想假设：</span>{concept.dimKeyHypothesis?.idealHypothesis || '待补充'}</p><p><span className="text-muted-foreground">低成本验证：</span>{concept.dimKeyHypothesis?.lowCostValidation || '待补充'}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-[15px]">7 初筛判断</CardTitle>{editButton('screening')}</CardHeader><CardContent className="space-y-2 text-sm"><p><span className="text-muted-foreground">机会吸引力：</span>{attractivenessText}</p><p>{concept.dimInitialScreening?.attractivenessReason || '待补充'}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-[15px]">8 机会逻辑图与证据边界</CardTitle>{editButton('evidence')}</CardHeader><CardContent className="space-y-4">{concept.generationQuality?.research ? <ResearchReview id={concept.id} name={concept.name} research={concept.generationQuality.research} onSaved={setConcept}/> : <OpportunityGraph graph={concept.logicGraph} evidence={evidence} />}{notes?.evidenceBoundary && <DetailRow label="证据边界补充" value={notes.evidenceBoundary} />}{concept.demandEvidence && <p className="text-sm whitespace-pre-line">{concept.demandEvidence}</p>}{!concept.generationQuality?.research && evidence.length > 0 && <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">查看关联资料的支持与边界</summary><div className="mt-3 space-y-3">{evidence.map((ev, index) => <div key={ev.itemId || ev.code || index} className="rounded-lg border p-3"><p className="font-medium">{(concept.logicGraph?.signalNodes.find(node => node.code === ev.code)?.itemId || (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(ev.itemId || '') ? ev.itemId : undefined)) ? <button className="text-primary hover:underline text-left" onClick={() => navigate(`/opportunity-library/${concept.logicGraph?.signalNodes.find(node => node.code === ev.code)?.itemId || ev.itemId}`)}>{ev.code} {ev.title}</button> : `${ev.code || ''} ${ev.title}`}</p>{ev.supportsClaim && <p className="mt-1 text-muted-foreground">支持：{ev.supportsClaim}</p>}{ev.cannotClaim && <p className="mt-1 text-muted-foreground">边界：{ev.cannotClaim}</p>}{ev.sourceUrl && /^https?:\/\//i.test(ev.sourceUrl) && <a className="text-primary" href={ev.sourceUrl} target="_blank" rel="noopener noreferrer">原文链接</a>}</div>)}</div></details>}{extraFields.length > 0 && <details className="text-sm"><summary className="cursor-pointer text-muted-foreground">其他已保存信息</summary><div className="mt-3 space-y-3">{extraFields.map(field => <DetailRow key={field.label} label={field.label} value={field.value} />)}</div></details>}</CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-[15px]">国内法规初步核验是否合规</CardTitle>{editButton('regulatory')}</CardHeader><CardContent className="space-y-3 text-sm">
          {legalLoading ? <p>正在查阅官方法规并核验…</p> : legal ? <>
            {legal.status === 'issues_found' && <p><strong>存在合规风险</strong></p>}<p>{legal.summary}</p>
            {legal.findings.map((item, index) => <div key={index} className="rounded-md border p-3"><p className="font-medium">{item.field}：“{item.quote}”</p><p className="mt-1">{item.reason}</p></div>)}
            {legal.sources.map(source => <p key={source.url}>法规依据：<a className="text-primary underline" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a></p>)}
            {legal.checkedAt && <p className="text-muted-foreground">法规查阅时间：{new Date(legal.checkedAt).toLocaleString('zh-CN')}</p>}
            <p className="text-muted-foreground">{legal.limitations}</p>
          </> : <p>核验暂不可用，请稍后重试。</p>}
          {notes?.regulatory && <DetailRow label="人工法规核验备注" value={notes.regulatory} />}
          <Button variant="outline" size="sm" disabled={legalLoading} onClick={() => void loadLegal(concept.id)}>重新核验</Button>
        </CardContent></Card>
      </div>

      <div className="flex items-center gap-3 mt-6">
        <Button variant="outline" onClick={() => navigate('/concepts')}>
          返回概念池
        </Button>
      </div>
    </div>
  );
};

export default ConceptDetailPage;
