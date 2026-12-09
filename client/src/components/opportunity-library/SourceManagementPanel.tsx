import { foodEditorialSection } from '@shared/food-editorial-sections';
import SocialCollectionDialog from './SocialCollectionDialog';
import { socialCollectionQuery, startSocialCollection } from './social-collection-api';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ExternalLink, QrCode, Pencil, Plus, Search, Trash2, PlugZap, ChevronLeft, ChevronRight } from 'lucide-react';
import { intelligenceApi } from '@/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { SOURCE_NATURES, SOURCE_NATURE_LABELS, INTELLIGENCE_PERMITTED_SCOPES, INTELLIGENCE_DEPLOYMENT_STATUSES, isSourceNature } from '@shared/api.interface';
import type { IntelligenceSource, CreateIntelligenceSourceRequest, IntelligenceAccessMethod, IntelligenceFeedFormat, SourceNature, IntelligencePermittedScope, IntelligenceDeploymentStatus, TestSourceResult } from '@shared/api.interface';
import { methodLabels, sourceTypeLabels, sourceStatusLabels, technicalLabels, deploymentLabels, scopeLabels, contentScopeLabels, errorMessage, formatDate, safeUrl } from './dashboard-utils';

const selectClass = 'h-10 rounded-md border border-input bg-background px-3 text-sm';
const labelClass = 'grid gap-1.5 text-sm font-medium';

const socialPlatforms = [
  { id: 'social-xiaohongshu', name: '小红书', url: 'https://www.xiaohongshu.com/' },
  { id: 'social-douyin', name: '抖音', url: 'https://www.douyin.com/' },
  { id: 'social-weibo', name: '微博', url: 'https://weibo.com/' },
];
function socialPlatform(source: IntelligenceSource) {
  return socialPlatforms.find(p => p.id === source.sourceId || p.name === source.sourceName.trim());
}


function SourceEditor({ source, onClose, onSaved }: { source?: IntelligenceSource; onClose: () => void; onSaved: () => void }) {
  const editorialSection = foodEditorialSection(source?.sourceId);
  const [form, setForm] = useState({
    sourceId: source?.sourceId || '', sourceName: source?.sourceName || '', publisher: source?.publisher || '',
    sourceType: source?.sourceType || 'industry_media', region: source?.region || '', language: source?.language || 'zh',
    website: source?.website || '', accessMethod: (source?.accessMethod || 'manual') as IntelligenceAccessMethod,
    feedUrl: source?.feedUrl || String(source?.accessConfig?.feed_url || ''), feedFormat: (source?.feedFormat || 'rss2') as IntelligenceFeedFormat,
    pageUrl: source?.pageUrl || source?.listUrl || String(source?.accessConfig?.page_url || ''),
    itemSelector: source?.htmlSelector?.itemSelector || '', titleSelector: source?.htmlSelector?.titleSelector || '',
    linkSelector: source?.htmlSelector?.linkSelector || '', summarySelector: source?.htmlSelector?.summarySelector || '',
    dateSelector: source?.htmlSelector?.dateSelector || '',
    sourceNature: (source && isSourceNature(source.sourceNature) ? source.sourceNature : 'industry_media') as SourceNature,
    permittedUseScope: (source?.permittedUseScope || 'directory_only') as IntelligencePermittedScope,
    deploymentStatus: (source?.deploymentStatus || 'pending_review') as IntelligenceDeploymentStatus,
    notes: source?.notes || '', contentScope: source?.contentScope || '',
  });
  const [error, setError] = useState('');
  const mutation = useMutation({
    mutationFn: (body: CreateIntelligenceSourceRequest) => source ? intelligenceApi.updateIntelligenceSource(source.id, body) : intelligenceApi.createIntelligenceSource(body),
    onSuccess: () => { toast.success(source ? '来源已更新' : '采集来源已添加'); onSaved(); onClose(); },
    onError: e => setError(errorMessage(e, '保存来源失败，请检查来源编号或名称是否重复')),
  });
  function field<K extends keyof typeof form>(key: K, value: typeof form[K]) { setForm(current => ({ ...current, [key]: value })); }
  function submit(event: React.FormEvent) {
    event.preventDefault(); setError('');
    if (!form.sourceName.trim()) { setError('请填写来源名称。'); return; }
    for (const value of [form.website, form.feedUrl, form.pageUrl]) {
      if (value.trim() && !safeUrl(value)) { setError('网址须以 http:// 或 https:// 开头，并使用有效地址。'); return; }
    }
    if (form.accessMethod === 'rss' && !form.feedUrl.trim()) { setError('RSS 来源需要填写订阅地址。'); return; }
    if (form.accessMethod === 'html_list' && (!form.pageUrl.trim() || (!editorialSection && !['ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', 'sialparis_sectoral_innovations'].includes(source?.sourceId ?? '') && (!form.itemSelector.trim() || !form.titleSelector.trim() || !form.linkSelector.trim())))) {
      setError('网页采集需要列表网址和条目、标题、链接三个定位规则。'); return;
    }
    const host = safeUrl(form.website || form.feedUrl || form.pageUrl);
    const sourceId = form.sourceId.trim() || `${host ? new URL(host).hostname.replace(/[^a-z0-9]/gi, '-') : 'source'}-${Date.now().toString(36)}`;
    mutation.mutate({
      sourceId, sourceName: form.sourceName.trim(), publisher: form.publisher.trim(), sourceType: form.sourceType,
      website: form.website.trim(), region: form.region.trim() || '待补充', language: form.language,
      accessMethod: form.accessMethod, feedUrl: form.feedUrl.trim(), feedFormat: form.feedFormat,
      pageUrl: form.pageUrl.trim(), sourceNature: form.sourceNature, permittedUseScope: form.permittedUseScope,
      deploymentStatus: form.deploymentStatus, notes: form.notes.trim(), contentScope: form.contentScope.trim(),
      ...(form.accessMethod === 'html_list' ? { htmlSelector: { itemSelector: form.itemSelector.trim(), titleSelector: form.titleSelector.trim(), linkSelector: form.linkSelector.trim(), summarySelector: form.summarySelector.trim(), dateSelector: form.dateSelector.trim() } } : {}),
      ...(source ? {} : { status: form.accessMethod === 'manual' ? 'active' : 'paused' }),
    });
  }
  return <Dialog open onOpenChange={value => { if (!value && !mutation.isPending) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{source ? '编辑采集来源' : '新增采集来源'}</DialogTitle><DialogDescription>配置网站和接入方式。新增自动来源默认暂停，确认配置与使用范围后可启用。</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={submit}>
        {error && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive break-words">{error}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>来源名称 *<Input autoFocus required maxLength={255} value={form.sourceName} onChange={e => field('sourceName', e.target.value)} placeholder="如：FoodBev" /></label>
          <label className={labelClass}>网站类型<select className={selectClass} value={form.sourceType} onChange={e => field('sourceType', e.target.value)}>{Object.entries(sourceTypeLabels).map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select></label>
        </div>
        <label className={labelClass}>网站首页<Input type="url" value={form.website} onChange={e => field('website', e.target.value)} placeholder="https://…" /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>采集方式<select className={selectClass} value={form.accessMethod} onChange={e => field('accessMethod', e.target.value as IntelligenceAccessMethod)}>{Object.entries(methodLabels).map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select></label>
          <label className={labelClass}>地区<Input value={form.region} onChange={e => field('region', e.target.value)} placeholder="如：中国、北美、日本、全球" /></label>
          <label className={labelClass}>语言<select className={selectClass} value={form.language} onChange={e => field('language', e.target.value)}><option value="zh">中文</option><option value="en">英文</option><option value="ja">日文</option><option value="ko">韩文</option><option value="pt">葡萄牙文</option><option value="other">其他语言</option></select></label>
          <label className={labelClass}>来源性质<select className={selectClass} value={form.sourceNature} onChange={e => field('sourceNature', e.target.value as SourceNature)}>{SOURCE_NATURES.map(v => <option key={v} value={v}>{SOURCE_NATURE_LABELS[v]}</option>)}</select></label>
        </div>
        {form.accessMethod === 'rss' && <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <label className={labelClass}>RSS 订阅地址 *<Input required type="url" value={form.feedUrl} onChange={e => field('feedUrl', e.target.value)} placeholder="https://…/feed/" /></label>
          <label className={labelClass}>订阅格式<select className={selectClass} value={form.feedFormat} onChange={e => field('feedFormat', e.target.value as IntelligenceFeedFormat)}><option value="rss2">RSS 2.0</option><option value="atom">Atom</option><option value="rdf">RSS 1.0 / RDF</option></select></label>
        </div>}
        {form.accessMethod === 'html_list' && <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
          <label className={labelClass}>资讯列表网址 *<Input required type="url" value={form.pageUrl} readOnly={Boolean(editorialSection)} onChange={e => field('pageUrl', e.target.value)} /></label>
          {editorialSection ? <p className="text-sm text-muted-foreground">采集 {editorialSection.scope} · 按当地发布日期筛选。</p> : ['ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', 'sialparis_sectoral_innovations'].includes(source?.sourceId ?? '') ? <p className="text-sm text-muted-foreground">{source?.sourceId === 'sialparis_sectoral_innovations' ? '采集 Sectoral innovations 栏目的文章卡片，按栏目显示日期筛选。' : source?.sourceId === 'nosh_com' ? '已适配 All Press Releases 新闻稿列表与月份归档，按官网 Posted 日期筛选。' : source?.sourceId === 'foodbev_com' ? '已适配 Latest news 主列表及分页，按官网发布日期筛选。' : source?.sourceId === 'nutritioninsight_npd' ? '已适配新品开发列表及分页，按网站 UTC 发布日期筛选。' : source?.sourceId === 'prnewswire_food_beverages' ? '已适配食品饮料 Latest 列表及分页，按美东时间筛选发布日期。' : source?.sourceId === 'prtimes_gourmet' ? '已适配美食新闻稿列表及分页，按日本时间筛选发布日期。' : source?.sourceId === 'ssnp_co_jp' ? '已适配新着記事的全部新闻列表及分页，按日本时间回查近两天。' : source?.sourceId === 'foodanddrinkbusiness_com_au' ? '已适配 News 新闻列表及分页，按悉尼时间回查近两天。' : source?.sourceId === 'minimeinsights_com' ? '已适配首页 LATEST STORIES 及其分页，按发布日期采集近两天文章。' : source?.sourceId === 'fooddive_com' ? '已适配首页 THE LATEST 及 More stories 分页，按原文发布日期采集。' : source?.sourceId === 'foodaily_com' ? '已适配 /articles 资讯主列表，按页面日期采集最新文章。' : source?.sourceId === 'snackandbakery_com' ? '已适配 Snack Products（6000）栏目，自动获取公开标题、摘要、美东发布日期和原文链接。' : source?.sourceId === 'foodingredientsfirst_com' ? '已适配 Food Ingredients First 新闻列表，自动获取公开标题、摘要、发布日期和原文链接。' : source?.sourceId === 'nutraingredients_com' ? '已适配指定四个 NutraIngredients 栏目，自动获取公开标题、摘要、首次发布日期和原文链接。' : source?.sourceId === 'foodnavigator_com' ? '已适配指定六个 FoodNavigator 栏目，自动获取公开标题、摘要、首次发布日期和原文链接。' : '已适配 IFT 资讯列表，自动获取公开标题、摘要、发布日期和原文链接。'}</p> : <div className="grid gap-3 sm:grid-cols-2">{([['itemSelector', '条目定位规则 *'], ['titleSelector', '标题定位规则 *'], ['linkSelector', '链接定位规则 *'], ['summarySelector', '摘要定位规则'], ['dateSelector', '日期定位规则']] as const).map(([key, text]) => <label className={labelClass} key={key}>{text}<Input required={['itemSelector', 'titleSelector', 'linkSelector'].includes(key)} value={form[key]} onChange={e => field(key, e.target.value)} /></label>)}</div>}
        </div>}
        {form.accessMethod === 'manual' && <p className="rounded-lg bg-secondary p-3 text-sm text-muted-foreground">手动维护来源会保留在看板中，不参加自动采集，可通过“补充条目”录入资料。</p>}
        <label className={labelClass}>采集内容范围<Input value={form.contentScope} onChange={e => field('contentScope', e.target.value)} placeholder="如：零食新品、风味、健康原料" /></label>
        <label className={labelClass}>备注<Textarea rows={2} value={form.notes} onChange={e => field('notes', e.target.value)} placeholder="用途、访问限制或需要人工跟进的事项" /></label>
        <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">更多来源信息与审核状态</summary><div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>来源编号<Input value={form.sourceId} onChange={e => field('sourceId', e.target.value)} readOnly={Boolean(source)} placeholder="留空自动生成" /></label>
          <label className={labelClass}>发布机构<Input value={form.publisher} onChange={e => field('publisher', e.target.value)} /></label>
          <label className={labelClass}>已确认使用范围<select className={selectClass} value={form.permittedUseScope} onChange={e => field('permittedUseScope', e.target.value as IntelligencePermittedScope)}>{INTELLIGENCE_PERMITTED_SCOPES.map(v => <option key={v} value={v}>{scopeLabels[v]}</option>)}</select></label>
          <label className={labelClass}>接入审核<select className={selectClass} value={form.deploymentStatus} onChange={e => field('deploymentStatus', e.target.value as IntelligenceDeploymentStatus)}>{INTELLIGENCE_DEPLOYMENT_STATUSES.map(v => <option key={v} value={v}>{deploymentLabels[v]}</option>)}</select></label>
        </div></details>
        <DialogFooter><Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>取消</Button><Button type="submit" disabled={mutation.isPending}>{mutation.isPending && <Spinner className="size-4" />}{source ? '保存修改' : '添加来源'}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

export default function SourceManagementPanel({ translationButton, polling = false, onStartSource }: { translationButton?: ReactNode; polling?: boolean; onStartSource?: (id: string) => void }) {
  const client = useQueryClient();
  const sourcesQuery = useQuery({ queryKey: ['intelligence-sources'], queryFn: intelligenceApi.getIntelligenceSources, refetchInterval: polling ? 4000 : false });
  const sources = sourcesQuery.data || [];
  const [loginPlatform, setLoginPlatform] = useState<(typeof socialPlatforms)[number] | null>(null);
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState('all');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<IntelligenceSource | 'new' | null>(null);
  const [removing, setRemoving] = useState<IntelligenceSource | null>(null);
  const [testResult, setTestResult] = useState<{ source: IntelligenceSource; result: TestSourceResult } | null>(null);
  const filtered = useMemo(() => sources.filter(s => {
    if (status === 'all' && s.status === 'deleted') return false;
    if (status !== 'all' && s.status !== status) return false;
    if (method !== 'all' && s.accessMethod !== method) return false;
    return `${s.sourceName} ${s.publisher} ${s.region} ${s.contentScope}`.toLowerCase().includes(search.trim().toLowerCase());
  }), [sources, search, method, status]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 8));
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);
  const visibleRows = filtered.slice((page - 1) * 8, page * 8);
  const showXiaohongshu = visibleRows.some(source => source.status !== 'deleted' && socialPlatform(source)?.id === 'social-xiaohongshu');
  const collectXiaohongshu = useMutation({
    mutationFn: () => startSocialCollection('xiaohongshu'),
    onSuccess: () => { void client.invalidateQueries({ queryKey: socialCollectionQuery.queryKey }); },
    onError: error => toast.error(errorMessage(error, '小红书采集启动失败')),
  });
  const socialQuery = useQuery({
    ...socialCollectionQuery,
    enabled: showXiaohongshu || Boolean(collectXiaohongshu.data),
    refetchInterval: query => query.state.data?.jobs.some(job => job.status === 'running') ||
      (collectXiaohongshu.data && !query.state.data?.jobs.some(job => job.id === collectXiaohongshu.data.id && job.status !== 'running'))
      ? 2500 : false,
  });
  const xiaohongshu = socialQuery.data?.platforms.find(platform => platform.id === 'xiaohongshu');
  const latestXiaohongshu = socialQuery.data?.jobs.find(job => job.platform === 'xiaohongshu');
  const submittedJob = collectXiaohongshu.data && socialQuery.data?.jobs.find(job => job.id === collectXiaohongshu.data.id);
  const awaitingXiaohongshu = Boolean(collectXiaohongshu.data && (!submittedJob || submittedJob.status === 'running'));
  const xiaohongshuRunning = collectXiaohongshu.isPending || awaitingXiaohongshu || latestXiaohongshu?.status === 'running';
  const completedSubmission = submittedJob && submittedJob.status !== 'running' ? submittedJob.id : undefined;
  useEffect(() => {
    if (!completedSubmission) return;
    void client.invalidateQueries({ queryKey: ['opportunity-items'] });
    void client.invalidateQueries({ queryKey: ['opportunity-stats'] });
    void client.invalidateQueries({ queryKey: ['intelligence-sources'] });
  }, [completedSubmission, client]);

  const refresh = () => { void client.invalidateQueries({ queryKey: ['intelligence-sources'] }); };
  const update = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) => intelligenceApi.updateIntelligenceSource(id, { status: next as IntelligenceSource['status'] }),
    onSuccess: (_, variables) => { refresh(); setRemoving(null); toast.success(variables.next === 'deleted' ? '来源已移除，历史条目保留' : variables.next === 'active' ? '来源已启用' : '来源已暂停'); },
    onError: e => toast.error(errorMessage(e, '更新来源状态失败')),
  });
  const testing = useMutation({
    mutationFn: (source: IntelligenceSource) => intelligenceApi.testSource(source.id),
    onSuccess: (result, source) => { setTestResult({ source, result }); refresh(); },
    onError: e => toast.error(errorMessage(e, '来源连接测试失败')),
  });
  return <>
    <Card id="collection-sources" className="scroll-mt-24">
      <CardContent className="p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div><h2 className="text-lg font-semibold">采集来源</h2><p className="mt-1 text-xs text-muted-foreground">管理接入方式与启停状态；社交平台请使用各行的“登录与采集”设置每日任务。</p></div>
          <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setEditor('new')}><Plus className="size-4" />新增来源</Button>{translationButton}</div>
        </div>
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="pl-9" placeholder="搜索来源、地区或内容范围" aria-label="搜索采集来源" /></div>
          <select aria-label="筛选采集方式" className={`${selectClass} w-auto min-w-32`} value={method} onChange={e => { setMethod(e.target.value); setPage(1); }}><option value="all">全部采集方式</option>{Object.entries(methodLabels).map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
          <select aria-label="筛选来源状态" className={`${selectClass} w-auto min-w-28`} value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="all">全部在库状态</option><option value="active">已启用</option><option value="paused">已暂停</option><option value="deleted">已移除</option></select>
        </div>
        {sourcesQuery.isLoading ? <div className="flex justify-center gap-2 py-10 text-sm text-muted-foreground"><Spinner className="size-4" />正在加载采集来源…</div> : sourcesQuery.isError ? <div role="alert" className="rounded-lg border border-destructive/25 p-4 text-sm text-destructive">来源加载失败，请检查服务连接。<Button variant="outline" className="ml-3" size="sm" onClick={() => void sourcesQuery.refetch()}>重新加载</Button></div> : <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[1020px] table-fixed text-left text-sm">
              <thead className="border-b bg-secondary/60 text-xs text-muted-foreground"><tr><th className="w-[31%] px-4 py-3 font-medium">来源</th><th className="w-[12%] px-3 py-3 font-medium">采集方式</th><th className="w-[9%] px-3 py-3 font-medium whitespace-nowrap">地区</th><th className="w-[12%] px-3 py-3 font-medium">来源性质</th><th className="w-[13%] px-3 py-3 font-medium">运行状态</th><th className="w-[23%] px-3 py-3 font-medium">管理操作</th></tr></thead>
              <tbody className="divide-y">{visibleRows.map(source => {
                const link = safeUrl(source.website || source.feedUrl || source.pageUrl);
                const social = socialPlatform(source);
                const checking = testing.isPending && testing.variables?.id === source.id;
                const updating = update.isPending && update.variables?.id === source.id;
                const region = !source.region || source.region === '商业数据库' ? '待补充' : source.region;
                return <tr key={source.id} className="align-top hover:bg-secondary/25">
                  <td className="px-4 py-4"><div className="flex items-start gap-2"><span className="break-words font-semibold leading-6">{source.sourceName}</span>{link && <a href={link} target="_blank" rel="noopener noreferrer" className="mt-1 shrink-0 text-muted-foreground hover:text-foreground" aria-label={`打开${source.sourceName}网站`}><ExternalLink className="size-3.5" /></a>}</div><div className="mt-1 text-xs leading-5 text-muted-foreground break-words">{social ? '账号链接 / 关键词二选一 · 每日采集 · 规则整理' : contentScopeLabels[source.contentScope] || source.contentScope || source.notes || sourceTypeLabels[source.sourceType] || '待补充来源信息'}</div><div className="mt-2 flex flex-wrap gap-1.5"><Badge variant="secondary" className="font-normal text-[10px]">{social ? '社交平台' : sourceTypeLabels[source.sourceType] || '其他来源'}</Badge><Badge variant="outline" className="font-normal text-[10px]">{scopeLabels[source.permittedUseScope] || '使用范围待核验'}</Badge></div></td>
                  <td className="px-3 py-4"><Badge variant="outline" className="whitespace-nowrap font-normal">{social ? '登录后采集' : methodLabels[source.accessMethod] || '待配置'}</Badge></td>
                  <td className="px-3 py-4 leading-6 break-words">{region}</td>
                  <td className="px-3 py-4 leading-6 text-muted-foreground">{SOURCE_NATURE_LABELS[source.sourceNature] || '其他／待核验'}</td>
                  <td className="px-3 py-4"><div className="flex items-center gap-1.5"><span className={`size-1.5 shrink-0 rounded-full ${source.status === 'active' ? 'bg-emerald-600' : 'bg-stone-400'}`} /><span>{sourceStatusLabels[source.status] || '待核查'}</span></div><p className="mt-1 text-xs text-muted-foreground">{technicalLabels[source.technicalStatus] || '未测试'}</p><p className="mt-1 text-[11px] leading-4 text-muted-foreground">{formatDate(source.checkedAt || source.lastSuccessAt)}</p>{source.lastFailureReason && <p className="mt-1 text-[11px] leading-4 text-amber-700 break-words">{source.lastFailureReason}</p>}</td>
                  <td className="px-3 py-4"><div className="flex flex-wrap gap-1">
                    {source.status === 'deleted' ? <Button variant="outline" size="sm" disabled={updating} onClick={() => update.mutate({ id: source.id, next: 'paused' })}>恢复为暂停</Button> : <>
                      {social && <Button variant="outline" size="sm" onClick={() => setLoginPlatform(social)} aria-label={`登录${social.name}`}><QrCode className="size-3.5" />登录与采集</Button>}
                      {social?.id === 'social-xiaohongshu' && <Button variant="outline" size="sm"
                        disabled={Boolean(xiaohongshuRunning || xiaohongshu?.loginWindowOpen || socialQuery.data?.platforms.some(platform => platform.busy))}
                        onClick={() => collectXiaohongshu.mutate()}>
                        {xiaohongshuRunning ? <><Spinner className="size-3.5" />采集中…</> : '立即采集'}
                      </Button>}
                      {(foodEditorialSection(source.sourceId) || ['foodtalks_cn', 'candyindustry_com', 'ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', 'sialparis_sectoral_innovations'].includes(source.sourceId)) && source.status === 'active' && onStartSource && <Button variant="outline" size="sm" disabled={polling} onClick={() => onStartSource(source.id)}>立即采集</Button>}
                      <Button variant="ghost" size="sm" onClick={() => setEditor(source)}><Pencil className="size-3.5" />编辑</Button>
                      {source.accessMethod !== 'manual' && <Button variant="ghost" size="sm" disabled={testing.isPending} onClick={() => testing.mutate(source)}>{checking ? <Spinner className="size-3.5" /> : <PlugZap className="size-3.5" />}测试</Button>}
                      <Button variant="outline" size="sm" disabled={updating} onClick={() => update.mutate({ id: source.id, next: source.status === 'active' ? 'paused' : 'active' })}>{updating ? <Spinner className="size-3.5" /> : source.status === 'active' ? '暂停' : '启用'}</Button>
                      <Button variant="ghost" size="icon" aria-label={`移除${source.sourceName}`} onClick={() => setRemoving(source)}><Trash2 className="size-3.5 text-muted-foreground" /></Button>
                    </>}
                  </div>
                    {social?.id === 'social-xiaohongshu' && (xiaohongshuRunning || completedSubmission) && <p role="status" className="mt-2 break-words text-xs text-muted-foreground">
                      {xiaohongshuRunning ? latestXiaohongshu?.status === 'running' ? latestXiaohongshu.message : '正在启动小红书采集…' : submittedJob?.message}
                    </p>}
                  </td>
                </tr>;
              })}{filtered.length === 0 && <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">{sources.length ? '没有符合条件的来源' : '尚未添加采集来源，点击“新增来源”开始。'}</td></tr>}</tbody>
            </table>
          </div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">共 {filtered.length} 个来源；表格可左右滚动查看完整操作。</p>{pageCount > 1 && <div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)} aria-label="来源上一页"><ChevronLeft className="size-4" /></Button><span className="text-xs text-muted-foreground">{page} / {pageCount}</span><Button variant="outline" size="sm" disabled={page >= pageCount} onClick={() => setPage(p => p + 1)} aria-label="来源下一页"><ChevronRight className="size-4" /></Button></div>}</div>
        </>}
      </CardContent>
    </Card>
    {loginPlatform && <SocialCollectionDialog platform={loginPlatform.id} onClose={() => setLoginPlatform(null)} />}
    {editor && <SourceEditor key={editor === 'new' ? 'new' : editor.id} source={editor === 'new' ? undefined : editor} onClose={() => setEditor(null)} onSaved={refresh} />}
    <Dialog open={Boolean(removing)} onOpenChange={value => { if (!value && !update.isPending) setRemoving(null); }}><DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>移除采集来源</DialogTitle><DialogDescription>移除“{removing?.sourceName}”后将不再采集，已保存的机会条目保留。可在“已移除”中恢复。</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setRemoving(null)}>取消</Button><Button variant="destructive" disabled={update.isPending} onClick={() => removing && update.mutate({ id: removing.id, next: 'deleted' })}>确认移除</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={Boolean(testResult)} onOpenChange={value => { if (!value) setTestResult(null); }}><DialogContent className="sm:max-w-lg"><DialogHeader><DialogTitle>来源连接测试</DialogTitle><DialogDescription>{testResult?.source.sourceName} · 测试只核对连接与解析，不自动入库。</DialogDescription></DialogHeader>{testResult && <div className="space-y-3 text-sm"><div className="grid grid-cols-3 gap-3 rounded-lg bg-secondary p-4"><div><p className="text-xs text-muted-foreground">响应状态</p><p className="mt-1 font-semibold">{testResult.result.httpStatus || '未收到响应'}</p></div><div><p className="text-xs text-muted-foreground">解析条目</p><p className="mt-1 font-semibold">{testResult.result.itemCount}</p></div><div><p className="text-xs text-muted-foreground">用时</p><p className="mt-1 font-semibold">{(testResult.result.durationMs / 1000).toFixed(1)} 秒</p></div></div><p role="status" className={`break-words ${testResult.result.error || (!testResult.result.itemCount && !((foodEditorialSection(testResult.source.sourceId) || ['foodtalks_cn', 'candyindustry_com', 'ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', 'sialparis_sectoral_innovations'].includes(testResult.source.sourceId)) && testResult.result.httpStatus === 200)) ? 'text-amber-700' : 'text-emerald-700'}`}>{testResult.result.error || (testResult.result.itemCount ? '连接和解析成功，已更新核查记录。' : (foodEditorialSection(testResult.source.sourceId) || ['foodtalks_cn', 'candyindustry_com', 'ift_org', 'foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', 'sialparis_sectoral_innovations'].includes(testResult.source.sourceId)) && testResult.result.httpStatus === 200 ? (foodEditorialSection(testResult.source.sourceId) ? '栏目可连接，本页暂无符合范围的文章。' : testResult.source.sourceId === 'ift_org' ? '扫描完成，近三天暂无文章。' : ['foodnavigator_com', 'nutraingredients_com', 'foodingredientsfirst_com', 'snackandbakery_com', 'fooddive_com', 'foodaily_com', 'minimeinsights_com', 'foodanddrinkbusiness_com_au', 'ssnp_co_jp', 'prtimes_gourmet', 'prnewswire_food_beverages', 'nutritioninsight_npd', 'foodbev_com', 'nosh_com', 'sialparis_sectoral_innovations'].includes(testResult.source.sourceId) ? '扫描完成，近两天暂无文章。' : '扫描完成，今天暂无文章。') : '端点可访问，但没有解析到条目，请检查列表格式或定位规则。')}</p></div>}<DialogFooter><Button onClick={() => setTestResult(null)}>完成</Button></DialogFooter></DialogContent></Dialog>
  </>;
}
