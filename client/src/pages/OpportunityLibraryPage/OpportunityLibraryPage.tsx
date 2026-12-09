import ControlledTagList from '@/components/opportunity-library/ControlledTagList';
import { TAG_DICTIONARY } from '@shared/opportunity-tagging';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertCircle, ArrowDown, ArrowUpRight, CheckCircle2, ChevronLeft, ChevronRight, Clock3, Database, FileCheck2, History, Languages, RefreshCw, Search, Trash2, TrendingUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { opportunityLibraryApi, intelligenceApi } from '@/api';
import { VERIFICATION_STATUS_LABELS } from '@shared/api.interface';
import type { CollectionResult, IntelligenceCheckRun, OpportunityItemListQuery, TranslatePendingResponse } from '@shared/api.interface';
import OpportunityItemDialog from '@/components/opportunity-library/OpportunityItemDialog';
import SourceManagementPanel from '@/components/opportunity-library/SourceManagementPanel';
import { coverageSummary, errorMessage, formatDate, runLabels, safeUrl } from '@/components/opportunity-library/dashboard-utils';

const PAGE_SIZE = 12;
const selectClass = 'h-10 rounded-md border border-input bg-background px-3 text-sm';
const views = [ ['all', '全部条目'], ['today_new', '今日新增'], ['week_changed', '近 7 天变化'], ['pending_verification', '待核验'], ['deleted', '已删除'] ] as const;

function RunRecord({ run }: { run: IntelligenceCheckRun }) {
  const failed = ['failed', 'partial_failure'].includes(run.status);
  return <div className="rounded-lg border p-4 text-sm">
    <div className="flex flex-wrap justify-between gap-2"><span className={`font-medium ${failed ? 'text-amber-700' : ''}`}>{runLabels[run.status] || '检查记录'}</span><span className="text-xs text-muted-foreground">{formatDate(run.runTime)}</span></div>
    <p className="mt-2 leading-6 text-muted-foreground">新增 {run.newCount} 条 · 更新 {run.updatedCount} 条 · 重复 {run.duplicateCount} 条 · 成功来源 {run.sourceCountSuccess} 个 · 失败 {run.sourceCountFailed || 0} 个</p>
    {run.coverageGaps && <p className="mt-2 break-words text-xs leading-5 text-amber-700">{run.coverageGaps}</p>}
    {run.failReason && <p className="mt-2 break-words text-xs leading-5 text-destructive">{run.failReason}</p>}
  </div>;
}

export default function OpportunityLibraryPage() {
  const client = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [dataOrigin, setDataOrigin] = useState<OpportunityItemListQuery['dataOrigin']>();
  const [tagFilters, setTagFilters] = useState<Record<string, string>>({});
  const [contentType, setContentType] = useState('all');
  const [view, setView] = useState<NonNullable<OpportunityItemListQuery['view']>>('all');
  const [page, setPage] = useState(1);
  const [jobId, setJobId] = useState<string | null>(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleStart, setScheduleStart] = useState('01:00');
  const [scheduleEnd, setScheduleEnd] = useState('21:00');
  const [scheduleInterval, setScheduleInterval] = useState(120);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const dateSpan = dateFrom && dateTo ? (Date.parse(dateTo + 'T00:00:00Z') - Date.parse(dateFrom + 'T00:00:00Z')) / 86400000 : 0;
  const todayBeijing = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const [translationOpen, setTranslationOpen] = useState(false);
  const [translationLimit, setTranslationLimit] = useState(10);
  const [translationResult, setTranslationResult] = useState<TranslatePendingResponse | null>(null);
  const [translationError, setTranslationError] = useState('');
  const [lastResult, setLastResult] = useState<CollectionResult | null>(null);
  const handledJob = useRef<string | null>(null);

  useEffect(() => { const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 350); return () => clearTimeout(timer); }, [searchInput]);
  const activeQuery = useQuery({ queryKey: ['collection-active'], queryFn: intelligenceApi.getActiveCollection, refetchInterval: 4000, staleTime: 0 });
  const jobQuery = useQuery({ queryKey: ['collection-job', jobId], queryFn: () => intelligenceApi.getCollectionJob(jobId!), enabled: Boolean(jobId), retry: false, refetchInterval: query => query.state.data?.status === 'running' ? 1500 : false, staleTime: 0 });
  const refreshData = () => Promise.all([
    client.invalidateQueries({ queryKey: ['opportunity-items'] }), client.invalidateQueries({ queryKey: ['opportunity-stats'] }),
    client.invalidateQueries({ queryKey: ['intelligence-sources'] }), client.invalidateQueries({ queryKey: ['check-run-latest'] }),
    client.invalidateQueries({ queryKey: ['check-runs'] }), client.invalidateQueries({ queryKey: ['collection-active'] }),
    client.invalidateQueries({ queryKey: ['intelligence-config'] }),
  ]);
  const start = useMutation({
    mutationFn: (sourceIds?: string[]) => intelligenceApi.startCollection(sourceIds),
    onSuccess: job => { handledJob.current = null; setJobId(job.id); void client.invalidateQueries({ queryKey: ['check-run-latest'] }); },
    onError: e => toast.error(errorMessage(e, '无法开始检查，请确认服务连接后重试')),
  });
  useEffect(() => { if (activeQuery.data?.status === 'running' && !jobId) setJobId(activeQuery.data.id); }, [activeQuery.data, jobId]);
  useEffect(() => {
    const job = jobQuery.data;
    if (!job || job.status === 'running' || handledJob.current === job.id) return;
    handledJob.current = job.id;
    if (job.result) {
      setLastResult(job.result);
      const message = `新增 ${job.result.newCount} 条，更新 ${job.result.updatedCount} 条`;
      if (job.result.status === 'failed') toast.error('检查失败，请查看检查记录');
      else if (job.result.status === 'partial_failure') toast.warning(`${message}，部分来源失败`);
      else if (job.result.status === 'no_auto_sources') toast.info('暂无可执行的自动来源，请先完善来源配置');
      else toast.success(`检查完成：${message}`);
    } else toast.error(job.error || '本次检查未完成，请查看记录后重试');
    setJobId(null); void refreshData();
  // refreshData only invalidates queries; job identity prevents duplicate completion handling.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobQuery.data]);
  useEffect(() => { if (jobId && jobQuery.isError) { toast.error(errorMessage(jobQuery.error, '运行记录无法读取，请刷新检查状态')); setJobId(null); void refreshData(); } }, [jobId, jobQuery.isError, jobQuery.error]);
  const running = start.isPending || jobQuery.data?.status === 'running' || activeQuery.data?.status === 'running' || Boolean(jobId && jobQuery.isLoading);
  const statsQuery = useQuery({ queryKey: ['opportunity-stats'], queryFn: opportunityLibraryApi.getOpportunityStats, refetchInterval: running ? 3000 : false });
  const latestQuery = useQuery({ queryKey: ['check-run-latest'], queryFn: intelligenceApi.getLatestCheckRun, refetchInterval: running ? 2500 : false });
  const sourcesQuery = useQuery({ queryKey: ['intelligence-sources'], queryFn: intelligenceApi.getIntelligenceSources, refetchInterval: running ? 4000 : false });
  const configQuery = useQuery({ queryKey: ['intelligence-config'], queryFn: intelligenceApi.getIntelligenceConfig, refetchInterval: 30000 });
  const logsQuery = useQuery({ queryKey: ['check-runs'], queryFn: () => intelligenceApi.getCheckRuns(10), enabled: logsOpen, refetchInterval: logsOpen && running ? 3000 : false });
  const activeFilterCount = Object.keys(tagFilters).length + Number(Boolean(dataOrigin));
  const query = { dataOrigin, page, pageSize: PAGE_SIZE, keyword: search || undefined, view, materialType: contentType === 'all' ? undefined : contentType, tagFilters: Object.keys(tagFilters).length ? JSON.stringify(tagFilters) : undefined } as OpportunityItemListQuery;
  const itemsQuery = useQuery({ queryKey: ['opportunity-items', query], queryFn: () => opportunityLibraryApi.getOpportunityItems(query), refetchInterval: 20000 });
  const stats = statsQuery.data;
  const latest = latestQuery.data ?? stats?.lastCheckRun;
  const coverage = useMemo(() => coverageSummary(sourcesQuery.data || [], latest), [sourcesQuery.data, latest]);
  const items = itemsQuery.data?.items || [];
  const total = itemsQuery.data?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  useEffect(() => { if (itemsQuery.isSuccess && page > totalPages) setPage(totalPages); }, [itemsQuery.isSuccess, page, totalPages]);
  const deleting = useMutation({ mutationFn: opportunityLibraryApi.softDeleteItem, onSuccess: () => { toast.success('条目已删除，可在已删除中恢复'); void refreshData(); }, onError: e => toast.error(errorMessage(e, '删除失败，请重试')) });
  const restoring = useMutation({ mutationFn: opportunityLibraryApi.restoreItem, onSuccess: () => { toast.success('条目已恢复'); void refreshData(); }, onError: e => toast.error(errorMessage(e)) });
  const translate = useMutation({
    mutationFn: () => intelligenceApi.translatePending(translationLimit),
    onSuccess: result => { setTranslationResult(result); void refreshData(); if (result.failed) toast.warning(`翻译成功 ${result.translated} 条，失败 ${result.failed} 条`); else toast.success(result.total ? `已翻译 ${result.translated} 条外文条目` : '本批次未发现待翻译的外文条目'); },
    onError: e => setTranslationError(errorMessage(e, '翻译失败，请检查翻译服务配置后重试')),
  });
  const saveSchedule = useMutation({
    mutationFn: intelligenceApi.updateWebsiteSchedule,
    onSuccess: result => { client.setQueryData(['intelligence-config'], result); setScheduleOpen(false); toast.success('网页采集时间已保存'); },
    onError: e => toast.error(errorMessage(e, '保存采集时间失败，请重试')),
  });
  const openSchedule = () => {
    const current = configQuery.data?.websiteSchedule;
    setScheduleStart(current?.startTime || '01:00'); setScheduleEnd(current?.endTime || '21:00'); setScheduleInterval(current?.intervalMinutes || 120); setDateFrom(current?.dateFrom || ''); setDateTo(current?.dateTo || ''); setScheduleOpen(true);
  };
  const failed = latest && ['failed', 'partial_failure'].includes(latest.status);
  const unknownRun = latest?.status === 'running' && !running;
  const sourceFailure = !running && (latest?.sourceCountFailed || 0) > 0
    ? (latest?.failReason?.split('；').find(part => part.startsWith('来源失败:')) || `本次有 ${latest?.sourceCountFailed} 个自动采集来源失败，请查看检查记录。`)
    : ''; 
  const translationButton = <Button variant="outline" disabled={translate.isPending} onClick={() => { setTranslationError(''); setTranslationResult(null); setTranslationOpen(true); }}><Languages className="size-4" />{translate.isPending ? '翻译中…' : '翻译外文条目'}</Button>;
  function switchView(next: typeof view) { setView(next); setPage(1); }

  return <div className="mx-auto max-w-7xl space-y-6 pb-8">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><div className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-muted-foreground"><span className="size-1.5 rounded-full bg-emerald-600" />资讯与机会积累</div><h1 className="text-2xl font-semibold tracking-tight">机会储备库</h1><p className="mt-2 text-sm text-muted-foreground">从来源检查到事实留存，让每条新品机会都有据可查。</p></div><div className="flex flex-wrap gap-2"><Link to="/sources"><Button variant="outline"><Database className="size-4" />来源管理</Button></Link><OpportunityItemDialog /></div></div>

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[{ label: '在库机会', value: stats?.total, icon: Database, target: 'all' }, { label: '今日新增', value: stats?.todayNew, icon: TrendingUp, target: 'today_new' }, { label: '近 7 天变化', value: stats?.weekChanged, icon: RefreshCw, target: 'week_changed' }, { label: '待核验条目', value: stats?.pendingVerification, icon: FileCheck2, target: 'pending_verification' }].map(card => <button key={card.label} onClick={() => switchView(card.target as typeof view)} className="rounded-xl border bg-card p-4 text-left transition-colors hover:bg-secondary/40 sm:p-5"><div className="flex items-center justify-between text-xs text-muted-foreground"><span>{card.label}</span><card.icon className="size-4" /></div><p className="mt-4 text-3xl font-semibold tabular-nums tracking-tight">{statsQuery.isLoading ? '…' : card.value?.toLocaleString('zh-CN') ?? '—'}</p><span className="mt-2 inline-flex items-center gap-1 text-[11px] text-muted-foreground">查看条目<ArrowUpRight className="size-3" /></span></button>)}
    </div>
    {statsQuery.isError && <p role="alert" className="text-sm text-destructive">统计暂时无法加载。<button className="ml-2 underline" onClick={() => void statsQuery.refetch()}>重新加载统计</button></p>}

    <section id="opportunity-items" className="space-y-4 scroll-mt-24"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">机会条目</h2><p className="mt-1 text-xs text-muted-foreground">当前筛选 {total.toLocaleString('zh-CN')} 条；点击条目查看完整事实与来源。</p></div><span className="text-xs text-muted-foreground">统计按北京时间计算</span></div>
      <div className="flex flex-wrap gap-1.5">{views.map(([value, text]) => <Button key={value} size="sm" variant={view === value ? 'default' : 'outline'} onClick={() => switchView(value)}>{text}{value === 'deleted' && stats ? ` ${stats.deletedCount}` : ''}</Button>)}</div>
      <div className="flex flex-wrap gap-3"><div className="relative min-w-48 flex-1"><Search className="absolute left-3 top-3 size-4 text-muted-foreground" /><Input value={searchInput} onChange={e => setSearchInput(e.target.value)} className="pl-9" placeholder="搜索条目标题、对象或核心事实" aria-label="搜索机会条目" /></div><select aria-label="筛选资料类型" className={selectClass} value={contentType} onChange={e => { setContentType(e.target.value); setPage(1); }}><option value="all">全部资料类型</option>{TAG_DICTIONARY['资料类型'].map(v => <option key={v} value={v}>{v}</option>)}</select></div>
      <details className="rounded-lg border p-4" open={undefined}>
        <summary className="cursor-pointer text-sm font-medium">展开标签筛选{activeFilterCount ? `（已选 ${activeFilterCount} 项）` : ''}</summary>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <label className="grid gap-1 text-xs text-muted-foreground">数据来源
            <select aria-label="筛选数据来源" className={selectClass} value={dataOrigin || ''} onChange={event => {
              setDataOrigin(event.target.value as OpportunityItemListQuery['dataOrigin'] || undefined);
              setPage(1);
            }}>
              <option value="">全部</option><option value="ai_collection">AI 采集</option><option value="manual_import">人工导入</option>
            </select>
          </label>
          {Object.entries(TAG_DICTIONARY).filter(([group]) => group !== '资料类型' && group !== '市场角色').map(([group, values]) => <label key={group} className="grid gap-1 text-xs text-muted-foreground">{group}
            <select aria-label={`筛选${group}`} className={selectClass} value={tagFilters[group] || ''} onChange={event => { const value = event.target.value; setTagFilters(current => { const next = { ...current }; if (value) next[group] = value; else delete next[group]; return next; }); setPage(1); }}>
              <option value="">全部</option>{values.map(value => <option key={value} value={value}>{value}</option>)}
            </select></label>)}
        </div>
        {activeFilterCount > 0 && <Button size="sm" variant="outline" className="mt-4" onClick={() => { setTagFilters({}); setDataOrigin(undefined); setPage(1); }}>清空标签筛选</Button>}
      </details>
      {itemsQuery.isLoading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"><Spinner className="size-5" />正在加载机会条目…</div> : itemsQuery.isError ? <Card><CardContent className="p-8 text-center text-sm"><p role="alert" className="text-destructive">条目加载失败，请检查服务连接。</p><Button variant="outline" className="mt-3" onClick={() => void itemsQuery.refetch()}>重新加载</Button></CardContent></Card> : items.length === 0 ? <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">{view === 'deleted' ? '暂无已删除条目' : '暂无符合条件的条目，可调整筛选或补充条目。'}</CardContent></Card> : <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{items.map(item => <Card key={item.id} className="transition-colors hover:border-stone-400"><CardContent className="flex h-full flex-col gap-3 p-5"><div className="flex flex-wrap justify-between gap-2"><span className="font-mono text-[11px] text-muted-foreground">{item.stableCode}</span><Badge variant={item.verificationStatus === 'verified' ? 'default' : 'secondary'}>{VERIFICATION_STATUS_LABELS[item.verificationStatus] || '待核验'}</Badge></div><Link to={`/opportunity-library/${item.id}`} className="text-base font-semibold leading-7 hover:underline break-words">{item.title}</Link><p className="line-clamp-3 text-sm leading-6 text-muted-foreground break-words">{item.coreFacts?.startsWith('【正文规则整理') ? '正文摘录（未核验）：' + item.coreFacts.split('【原文正文】')[1]?.trim() : item.coreFacts || '核心事实待补充'}</p><ControlledTagList tagging={item.controlledTagging} compact /><div className="mt-auto flex flex-wrap justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">{safeUrl(item.sourceUrl) ? <a href={safeUrl(item.sourceUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 break-words hover:text-foreground">{item.sourceName || '查看原始来源'}<ArrowUpRight className="size-3 shrink-0" /></a> : <span>{item.sourceName || '来源待补充'}</span>}<span>发布：{formatDate(item.publishDate, false)}</span></div>{view === 'deleted' ? <Button variant="outline" size="sm" disabled={restoring.isPending} onClick={() => restoring.mutate(item.id)}><Trash2 className="size-3.5" />恢复条目</Button> : <Button variant="outline" size="sm" className="self-end text-destructive" disabled={deleting.isPending} onClick={() => { if (window.confirm(`确定删除条目“${item.title}”吗？可在已删除中恢复。`)) deleting.mutate(item.id); }}><Trash2 className="size-3.5" />删除</Button>}</CardContent></Card>)}</div>}
      {totalPages > 1 && <nav aria-label="机会条目分页" className="flex flex-wrap items-center justify-center gap-3 py-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
          <ChevronLeft className="size-4" />上一页
        </Button>
        <span className="text-sm text-muted-foreground tabular-nums">第 {page} / {totalPages} 页</span>
        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
          下一页<ChevronRight className="size-4" />
        </Button>
        <form key={page} className="flex items-center gap-2" onSubmit={event => {
          event.preventDefault();
          const target = Number(new FormData(event.currentTarget).get('page'));
          if (Number.isInteger(target) && target >= 1 && target <= totalPages) setPage(target);
        }}>
          <Input name="page" type="number" inputMode="numeric" min={1} max={totalPages} step={1} required
            aria-label="输入要跳转的页码" placeholder="页码" className="h-8 w-24" />
          <Button type="submit" variant="outline" size="sm">跳转</Button>
        </form>
      </nav>}
    </section>

    <Card><CardContent className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:justify-between sm:p-6">
      <div className="flex min-w-0 gap-3">
        <div className="mt-1 shrink-0">{running ? <Spinner className="size-6 text-emerald-700" /> : failed || latest?.status === 'no_auto_sources' || unknownRun ? <AlertCircle className="size-6 text-amber-600" /> : latest ? <CheckCircle2 className="size-6 text-emerald-700" /> : <Clock3 className="size-6 text-muted-foreground" />}</div>
        <div className="min-w-0"><p className={`text-base font-semibold sm:text-lg ${running ? 'text-emerald-800' : failed || unknownRun ? 'text-amber-800' : latest ? 'text-emerald-800' : ''}`}>{running ? '正在检查采集来源…' : latest ? unknownRun ? '上次检查未完成，可重新发起' : `本次新增 ${latest.newCount} 条，更新 ${latest.updatedCount} 条` : latestQuery.isLoading ? '正在读取检查状态…' : '尚无检查记录'}</p><p className="mt-1 text-sm text-muted-foreground">最近检查（北京时间）：{formatDate(latest?.runTime)}{latest && !running && <span className="ml-2">{runLabels[latest.status] || '待核查'}</span>}</p>{sourceFailure && <p role="alert" className="mt-2 max-w-3xl break-words text-sm leading-6 text-amber-700">{sourceFailure}</p>}{running && <p className="mt-2 text-xs text-muted-foreground">后台任务正在运行，可以继续浏览；刷新页面后会恢复运行状态。</p>}{latestQuery.isError && <p className="mt-2 text-sm text-destructive">检查状态读取失败，请重新加载。<button className="ml-1 underline" onClick={() => void latestQuery.refetch()}>重试</button></p>}</div>
      </div>
      <div className="flex shrink-0 flex-col gap-3 lg:items-end"><div className="text-xs leading-5 text-muted-foreground">网页采集时间：{configQuery.data?.dailyCheckTime || '—'}（北京时间），{configQuery.data?.websiteSchedule?.dateFrom && configQuery.data?.websiteSchedule?.dateTo ? `每次回查 ${configQuery.data.websiteSchedule.dateFrom} 至 ${configQuery.data.websiteSchedule.dateTo}。` : '每次回查网站当地今天和昨天。'}{configQuery.data?.enabled === false && <span className="ml-1 text-amber-700">自动检查未启用</span>}{configQuery.isError && <span className="ml-1 text-amber-700">配置读取失败</span>}
        {([['FoodTalks', configQuery.data?.foodTalksSchedule], ['Candy Industry', configQuery.data?.candyIndustrySchedule], ['IFT', configQuery.data?.iftSchedule], ['FoodNavigator', configQuery.data?.foodNavigatorSchedule], ['NutraIngredients', configQuery.data?.nutraIngredientsSchedule], ['Food Ingredients First', configQuery.data?.foodIngredientsFirstSchedule], ['Snack Food & Wholesale Bakery', configQuery.data?.snackAndBakerySchedule], ['Food Dive', configQuery.data?.foodDiveSchedule], ['Foodaily', configQuery.data?.foodailySchedule]] as const).map(([name, schedule]) => schedule && (!schedule.sourceActive || schedule.rateLimited) ? <p className="mt-1 text-amber-700" key={name}>{name}：{!schedule.sourceActive ? '来源已暂停' : '遇到限流，暂停采集；请测试来源'}</p> : null)}</div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={openSchedule} disabled={configQuery.isLoading || configQuery.isError}>设置采集时间</Button><Button variant="outline" onClick={() => setLogsOpen(true)}><History className="size-4" />检查记录</Button><Button variant="outline" disabled={running} onClick={() => start.mutate()}><RefreshCw className={`size-4 ${running ? 'animate-spin' : ''}`} />{running ? '检查中…' : '立即检查'}</Button></div>{configQuery.data?.enabled && configQuery.data.nextRunAt && <p className="text-[11px] text-muted-foreground">下次检查（北京时间）：{formatDate(configQuery.data.nextRunAt)}</p>}</div>
    </CardContent></Card>

    <Card><CardContent className="p-5 sm:p-6"><div className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">{[
      { label: '运行检查', value: latest ? `${coverage.checked}/${coverage.checkedTotal}` : '尚未运行', note: '最近一次成功 / 自动来源' },
      { label: '手动维护', value: sourcesQuery.isSuccess ? coverage.manual : '—', note: '当前需人工补充的来源' },
      { label: '未适配', value: sourcesQuery.isSuccess || latest ? coverage.unadapted : '—', note: '仍需完善采集配置' },
      { label: '本次失败', value: coverage.failed ?? '—', note: '与无新增分别记录' },
    ].map(cell => <div key={cell.label}><p className="text-2xl font-semibold tabular-nums">{cell.value}</p><p className="mt-1 text-sm text-muted-foreground">{cell.label}</p><p className="mt-1 text-[11px] text-muted-foreground">{cell.note}</p></div>)}</div><div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t pt-4"><p className="text-xs text-muted-foreground">{sourcesQuery.isSuccess ? `已登记 ${coverage.total} 个来源，当前启用自动来源 ${coverage.automatic} 个；不承诺穷尽全球信息。` : '采集来源覆盖情况加载中…'}</p><a href="#collection-sources" className="inline-flex items-center gap-1 text-xs font-medium">查看来源<ArrowDown className="size-3" /></a></div></CardContent></Card>


    <SourceManagementPanel translationButton={translationButton} polling={running} onStartSource={id => start.mutate([id])} />

    <Dialog open={scheduleOpen} onOpenChange={value => { if (!saveSchedule.isPending) setScheduleOpen(value); }}><DialogContent><DialogHeader><DialogTitle>设置网页采集时间</DialogTitle><DialogDescription>每天按北京时间执行，从开始时间起按间隔采集，最后一次不晚于结束时间。</DialogDescription></DialogHeader><div className="grid gap-4 sm:grid-cols-2"><label className="grid gap-2 text-sm font-medium">开始时间<Input type="time" value={scheduleStart} onChange={e => setScheduleStart(e.target.value)} /></label><label className="grid gap-2 text-sm font-medium">结束时间<Input type="time" value={scheduleEnd} onChange={e => setScheduleEnd(e.target.value)} /></label><label className="grid gap-2 text-sm font-medium sm:col-span-2">采集间隔（分钟）<Input type="number" min={15} max={1440} step={1} value={scheduleInterval} onChange={e => setScheduleInterval(Number(e.target.value))} /><span className="text-xs font-normal text-muted-foreground">可填写 15—1440 分钟；例如 120 分钟为每两小时。</span></label><label className="grid gap-2 text-sm font-medium">回查开始日期<Input type="date" max={todayBeijing} value={dateFrom} onChange={e => setDateFrom(e.target.value)} /></label><label className="grid gap-2 text-sm font-medium">回查结束日期<Input type="date" max={todayBeijing} value={dateTo} onChange={e => setDateTo(e.target.value)} /></label><p className="text-xs text-muted-foreground sm:col-span-2">两项都不选时回查网站当地今天和昨天；选定后每次按固定日期回查，最多 30 个自然日。</p></div><DialogFooter><Button variant="outline" disabled={saveSchedule.isPending} onClick={() => setScheduleOpen(false)}>取消</Button><Button disabled={saveSchedule.isPending || !scheduleStart || !scheduleEnd || scheduleStart > scheduleEnd || !Number.isInteger(scheduleInterval) || scheduleInterval < 15 || scheduleInterval > 1440 || Boolean(dateFrom) !== Boolean(dateTo) || dateSpan < 0 || dateSpan >= 30 || dateTo > todayBeijing} onClick={() => saveSchedule.mutate({ startTime: scheduleStart, endTime: scheduleEnd, intervalMinutes: scheduleInterval, lookbackDays: 2, dateFrom: dateFrom || null, dateTo: dateTo || null })}>{saveSchedule.isPending ? '保存中…' : '保存设置'}</Button></DialogFooter></DialogContent></Dialog>

    <Dialog open={logsOpen} onOpenChange={setLogsOpen}><DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>采集检查记录</DialogTitle><DialogDescription>最近 10 次检查；无新增、部分失败和未适配分别留痕。</DialogDescription></DialogHeader><div className="space-y-3">{logsQuery.isLoading ? <Spinner className="size-5" /> : logsQuery.isError ? <p role="alert" className="text-sm text-destructive">检查记录加载失败。<button className="ml-1 underline" onClick={() => void logsQuery.refetch()}>重试</button></p> : logsQuery.data?.length ? logsQuery.data.map(run => <RunRecord run={run} key={run.id} />) : <p className="py-6 text-sm text-muted-foreground">还没有检查记录。</p>}{lastResult && <details className="rounded-lg border p-4"><summary className="cursor-pointer text-sm font-medium">最近手动检查的逐来源结果</summary><div className="mt-3 space-y-3">{lastResult.sourceResults.map(source => <div key={source.sourceId} className="border-t pt-2 text-xs leading-5"><p className="font-medium">{source.sourceName} · {source.status === 'success' ? '成功' : source.status === 'failed' ? '失败' : source.status === 'skipped_manual' ? '手动维护' : '未适配'}</p><p className="text-muted-foreground">新增 {source.newCount} · 更新 {source.updatedCount} · 重复 {source.duplicateCount}</p>{source.failReason && <p className="break-words text-amber-700">{source.failReason}</p>}</div>)}</div></details>}</div><DialogFooter><Button onClick={() => setLogsOpen(false)}>关闭</Button></DialogFooter></DialogContent></Dialog>

    <Dialog open={translationOpen} onOpenChange={value => { if (!translate.isPending) setTranslationOpen(value); }}><DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>翻译外文条目</DialogTitle><DialogDescription>外文标题与核心内容会在后台自动翻译。这里也可手动补译，原文及网站名称会保留，不计为新增市场信号。</DialogDescription></DialogHeader><div className="space-y-4">{configQuery.data?.translationConfigured === false && <p className="rounded-lg bg-amber-50 p-3 text-sm leading-6 text-amber-800">翻译服务尚未就绪。请检查本地语言包或 AI 服务配置。</p>}{translationError && <p role="alert" className="rounded-lg border border-destructive/25 p-3 text-sm text-destructive break-words">{translationError}</p>}<label className="grid gap-2 text-sm font-medium">本次最多处理<select className={selectClass} value={translationLimit} disabled={translate.isPending} onChange={e => setTranslationLimit(Number(e.target.value))}>{[5, 10, 20, 50].map(n => <option key={n} value={n}>{n} 条</option>)}</select></label>{translate.isPending && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner className="size-4" />正在翻译并保存，请保留此窗口…</p>}{translationResult && <div className="space-y-3"><div role="status" className="rounded-lg bg-secondary p-4 text-sm">发现 {translationResult.total} 条 · 成功 {translationResult.translated} 条 · 失败 {translationResult.failed} 条</div>{translationResult.items.slice(0, 5).map(item => <div key={item.id} className="rounded-lg border p-3 text-sm leading-6 break-words"><p className="text-xs text-muted-foreground">{item.titleBefore}</p><p className="mt-1">{item.titleAfter}</p></div>)}</div>}</div><DialogFooter><Button variant="outline" disabled={translate.isPending} onClick={() => setTranslationOpen(false)}>关闭</Button><Button disabled={translate.isPending || configQuery.data?.translationConfigured === false} onClick={() => { setTranslationError(''); setTranslationResult(null); translate.mutate(); }}>{translate.isPending ? <Spinner className="size-4" /> : <Languages className="size-4" />}开始翻译</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
