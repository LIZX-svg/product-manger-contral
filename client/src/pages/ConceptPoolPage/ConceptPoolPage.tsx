import { SCREENING_RESULT_LABELS } from '@shared/api.interface';
import { ConceptSectionEditor } from '@/components/ConceptSectionEditor';
import { downloadConceptWord } from '@/api/concept-word';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DeleteConceptButton } from '@/components/DeleteConceptButton';
import { Spinner } from '@/components/ui/spinner';
import { Search, Filter, Plus, ChevronLeft, ChevronRight, Download, Pencil } from 'lucide-react';
import { conceptsApi, monthlyTasksApi } from '@/api';
import type { MonthlyTask } from '@shared/api.interface';
import type { ConceptCard } from '@/api/concepts';
import { logger } from '@/utils/logger';
import { toast } from 'sonner';
import { countEvidenceLinks, recommendationLabel } from '@shared/concept-recommendation';

const PAGE_SIZE = 12;
type ExportSelection = { filterKey: string; allMatching: boolean; ids: Set<string> };

const resultMeta: Record<
  string,
  { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }
> = {
  pending: { label: '待初筛', variant: 'secondary' },
  deep_research: { label: SCREENING_RESULT_LABELS.deep_research, variant: 'default' },
  more_evidence: { label: '需更多证据', variant: 'outline' },
  hold: { label: '暂不推进', variant: 'outline' },
};

function ConceptPoolPage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [params, setParams] = useSearchParams();
  const taskId = params.get('taskId') || 'all';
  function setTaskId(id: string) {
    const next = new URLSearchParams(params);
    if (id === 'all') next.delete('taskId'); else next.set('taskId', id);
    setParams(next);
  }
  const [category, setCategory] = useState('all');
  const [audience, setAudience] = useState('');
  const [timeWindow, setTimeWindow] = useState('all');
  const [sortBy, setSortBy] = useState('createdAt');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [tasks, setTasks] = useState<MonthlyTask[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [benchmarkProgress, setBenchmarkProgress] = useState<{ total: number; pending: number; failed: number; failures: Array<{ id: string; error: string }> } | null>(null);
  const [listRevision, setListRevision] = useState(0);
  const [benchmarkRetrying, setBenchmarkRetrying] = useState(false);

  const [concepts, setConcepts] = useState<ConceptCard[]>([]);
  const [renaming, setRenaming] = useState<ConceptCard | null>(null);
  const [selection, setSelection] = useState<ExportSelection | null>(null);
  const [exporting, setExporting] = useState(false);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadedFilterKey, setLoadedFilterKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const filters = useMemo(() => ({
    search: search || undefined,
    screeningResult: filter === 'all' ? undefined : filter,
    monthlyTaskId: taskId === 'all' ? undefined : taskId,
    category: category === 'all' ? undefined : category,
    audienceKeyword: audience.trim() || undefined,
    timeWindow, sortBy, includeArchived, includeDemo,
  }), [search, filter, taskId, category, audience, timeWindow, sortBy, includeArchived, includeDemo]);
  const filterKey = JSON.stringify(filters);
  const currentSelection = selection?.filterKey === filterKey ? selection : null;
  const selectedCount = currentSelection?.allMatching ? Math.max(0, total - currentSelection.ids.size) : currentSelection?.ids.size ?? 0;
  const canSelect = !isLoading && !error && loadedFilterKey === filterKey && searchInput.trim() === search;

  useEffect(() => { setSelection(null); }, [filterKey]);

  function toggleSelected(id: string, checked: boolean) {
    setSelection(previous => {
      const current = previous?.filterKey === filterKey ? previous : null;
      const allMatching = current?.allMatching ?? false;
      const ids = new Set(current?.ids);
      if (checked !== allMatching) ids.add(id);
      else ids.delete(id);
      return { filterKey, allMatching, ids };
    });
  }

  function removeDeletedSelection(id: string) {
    setSelection(current => {
      if (!current?.ids.has(id)) return current;
      const ids = new Set(current.ids);
      ids.delete(id);
      return { ...current, ids };
    });
    setListRevision(value => value + 1);
  }

  async function exportSelected() {
    if (!canSelect || !currentSelection || !selectedCount || exporting) return;
    setExporting(true);
    try {
      await downloadConceptWord(currentSelection.allMatching
        ? { filters, excludedIds: [...currentSelection.ids] }
        : { ids: [...currentSelection.ids] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '导出失败，请重试。');
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const all: MonthlyTask[] = [];
        for (let page = 1; ; page++) {
          const result = await monthlyTasksApi.getMonthlyTasks({ page, pageSize: 100 });
          all.push(...result.items);
          if (all.length >= result.total || result.items.length === 0) break;
        }
        const available = await conceptsApi.listCategories();
        if (!cancelled) { setTasks(all); setCategories(available); }
      } catch (err) { logger.error('加载概念筛选选项失败', err); }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let stopped = false; let previous: number | undefined;
    const check = async () => { try { const progress = await conceptsApi.getBenchmarkBackfillStatus(); if (stopped) return; setBenchmarkProgress(progress); if (previous !== undefined && progress.pending < previous) setListRevision(n => n + 1); previous = progress.pending; } catch { /* 保持概念列表可用 */ } };
    void check(); const timer = window.setInterval(() => void check(), 10000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, []);

  // 搜索防抖
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await conceptsApi.listConcepts({ ...filters, page, pageSize: PAGE_SIZE });
        if (!cancelled) {
          setConcepts(res.items);
          setTotal(res.total);
          setLoadedFilterKey(filterKey);
          const lastPage = Math.max(1, Math.ceil(res.total / PAGE_SIZE));
          if (page > lastPage) setPage(lastPage);
        }
      } catch (err) {
        logger.error('加载概念池失败', err);
        if (!cancelled) setError('加载概念失败，请稍后重试');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [page, filters, filterKey, listRevision]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(total / PAGE_SIZE)),
    [total],
  );

  return (
    <div className="max-w-6xl mx-auto">
      {renaming && <ConceptSectionEditor concept={renaming} section="rename"
        onClose={() => setRenaming(null)} onSaved={changed => {
          setConcepts(current => current.map(card => card.id === changed.id ? { ...card, name: changed.name } : card));
          setListRevision(value => value + 1);
        }} />}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-[20px] font-semibold tracking-[-0.01em] text-foreground">
            概念池
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            共 {total} 个概念，浏览并进入详情完成初筛
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" disabled={exporting || !canSelect || !total} onClick={() => setSelection({ filterKey, allMatching: true, ids: new Set() })}>
            全选筛选结果
          </Button>
          {currentSelection && (selectedCount > 0 || currentSelection.allMatching) &&
            <Button variant="ghost" disabled={exporting} onClick={() => setSelection(null)}>清空选择</Button>}
          <Button variant="outline" disabled={exporting || !canSelect || !selectedCount} onClick={() => void exportSelected()}>
            {exporting ? <Spinner className="size-4" /> : <Download className="size-4" />}
            {exporting ? '正在导出 Word…' : `导出 Word${selectedCount ? `（${selectedCount}）` : ''}`}
          </Button>
          <Button onClick={() => navigate('/generator')}><Plus className="size-4" />生成概念</Button>
        </div>
      </div>

      {benchmarkProgress && benchmarkProgress.total > 0 && <div className="mb-4 rounded-lg border p-3 text-sm" role="status">
        竞品匹配：已处理 {benchmarkProgress.total - benchmarkProgress.pending} / {benchmarkProgress.total} 张{benchmarkProgress.pending > 0 ? `，正在处理 ${benchmarkProgress.pending} 张` : ''}；未完成 {benchmarkProgress.failed} 张。
        {benchmarkProgress.failed > 0 && benchmarkProgress.pending === 0 && <Button size="sm" variant="outline" className="ml-3" disabled={benchmarkRetrying} onClick={() => { setBenchmarkRetrying(true); void conceptsApi.startBenchmarkBackfill().then(() => conceptsApi.getBenchmarkBackfillStatus()).then(setBenchmarkProgress).catch(() => toast.error('无法启动重新匹配')).finally(() => setBenchmarkRetrying(false)); }}>重新匹配未完成项</Button>}
        {benchmarkProgress.failures.length > 0 && <details className="mt-2 text-xs"><summary className="cursor-pointer">查看未完成的概念</summary><div className="mt-2 space-y-1">{benchmarkProgress.failures.map(item => <button className="block text-left text-primary underline" key={item.id} onClick={() => navigate(`/concepts/${item.id}`)}>查看概念：{item.error}</button>)}</div></details>}
      </div>}

      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="搜索概念名称或描述"
            className="pl-9"
          />
        </div>
        <label className="flex items-center gap-2 text-sm">月度任务<select aria-label="月度任务" className="h-10 rounded-md border bg-background px-3" value={taskId} onChange={e => { setTaskId(e.target.value); setPage(1); }}><option value="all">全部</option>{tasks.map(task => <option key={task.id} value={task.id}>{task.taskName || task.monthLabel}</option>)}</select></label>
        <div className="flex items-center gap-2">
          <Filter className="size-4 text-muted-foreground" />
          <Select
            value={filter}
            onValueChange={(v) => {
              setFilter(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="筛选状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="pending">待初筛</SelectItem>
              <SelectItem value="deep_research">{SCREENING_RESULT_LABELS.deep_research}</SelectItem>
              <SelectItem value="more_evidence">需更多证据</SelectItem>
              <SelectItem value="hold">暂不推进</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm">品类<select aria-label="品类" className="h-10 rounded-md border bg-background px-3" value={category} onChange={e => { setCategory(e.target.value); setPage(1); }}><option value="all">全部</option>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm">目标人群<Input aria-label="目标人群" placeholder="输入人群关键词" value={audience} onChange={e => { setAudience(e.target.value); setPage(1); }} /></label>
        <label className="flex items-center gap-2 text-sm">时间窗口<select aria-label="时间窗口" className="h-10 rounded-md border bg-background px-3" value={timeWindow} onChange={e => { setTimeWindow(e.target.value); setPage(1); }}><option value="all">全部</option><option value="7d">近7天</option><option value="30d">近30天</option><option value="90d">近90天</option></select></label>
        <label className="flex items-center gap-2 text-sm">排序<select aria-label="排序" className="h-10 rounded-md border bg-background px-3" value={sortBy} onChange={e => { setSortBy(e.target.value); setPage(1); }}><option value="createdAt">创建时间</option><option value="updatedAt">更新时间</option><option value="recommendation">推荐度</option></select></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeArchived} onChange={e => { setIncludeArchived(e.target.checked); setPage(1); }} />显示已归档</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={includeDemo} onChange={e => { setIncludeDemo(e.target.checked); setPage(1); }} />显示示例数据</label>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20 text-muted-foreground">
          <Spinner className="size-5 mr-2" />
          加载中…
        </div>
      ) : error ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {error}
          </CardContent>
        </Card>
      ) : concepts.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            没有符合条件的概念
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {concepts.map((concept) => {
              const key = concept.screeningResult ?? 'pending';
              const meta = resultMeta[key] ?? resultMeta.pending;
              const sourceCount = concept.recommendationSourceCount ?? countEvidenceLinks(concept.dimEvidenceItems);
              const recommendation = recommendationLabel(sourceCount);
              return (
                <Card
                  key={concept.id}
                  className="cursor-pointer hover-elevate"
                  onClick={() => navigate(`/concepts/${concept.id}`)}
                >
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-primary"
                          aria-label={`选择导出 ${concept.name}`}
                          checked={Boolean(currentSelection && currentSelection.allMatching !== currentSelection.ids.has(concept.id))}
                          disabled={exporting || !canSelect}
                          onClick={event => event.stopPropagation()}
                          onChange={event => toggleSelected(concept.id, event.target.checked)} />
                        <div className="flex min-w-0 items-start gap-1">
                          <h3 className="min-w-0 break-words text-[15px] font-medium leading-snug text-foreground">{concept.name}</h3>
                          <Button type="button" variant="ghost" size="icon" className="-mt-1 size-7 shrink-0 text-muted-foreground"
                            title="改名" aria-label={`修改概念卡名称「${concept.name}」`}
                            onClick={event => { event.stopPropagation(); setRenaming(concept); }}>
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                      <Badge className="shrink-0" variant={meta.variant}>{meta.label}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mb-4 line-clamp-2 min-h-[2.5rem]">
                      {concept.oneLiner || '—'}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border">
                      <Badge variant="secondary">{concept.category || '未分类'}</Badge>
                      <span className="text-xs text-muted-foreground">
                        {sourceCount ? `推荐度：${recommendation}（${sourceCount} 条原文）` : '暂无推荐度'}
                      </span>
                      <DeleteConceptButton compact id={concept.id} name={concept.name} onDeleted={() => removeDeletedSelection(concept.id)} />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="size-4" />
                上一页
              </Button>
              <span className="text-sm text-muted-foreground px-2">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                下一页
                <ChevronRight className="size-4" />
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default ConceptPoolPage;
