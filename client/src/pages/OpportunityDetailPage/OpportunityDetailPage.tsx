import EditOpportunityTags from '@/components/opportunity-library/EditOpportunityTags';
import ControlledTagList from '@/components/opportunity-library/ControlledTagList';
import type { ControlledTagging } from '@shared/opportunity-tagging';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { opportunityLibraryApi } from '@/api';
import { logger } from '@/utils/logger';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

interface OpportunityDetail {
  controlledTagging?: ControlledTagging | null;
  bodyReadStatus?: { status: 'success' | 'failed'; error: string | null; checkedAt: string } | null;
  id: string;
  stableCode: string | null;
  title: string;
  originalTitle?: string | null;
  originalCoreFacts?: string | null;
  objectName: string | null;
  coreFacts: string | null;
  unconfirmedItems?: string | null;
  contentType: string | null;
  sourceUrl: string | null;
  sourceName: string | null;
  sourceNature: string | null;
  verificationStatus: string | null;
  publishDate: string | null;
  eventDate: string | null;
  eventRegion: string | null;
  weilongImplication: string | null;
  categoryTags: string[] | null;
  flavorTags: string[] | null;
  ingredientTags: string[] | null;
  regionTags: string[] | null;
  audienceTags: string[] | null;
  scenarioTags: string[] | null;
  channelTags: string[] | null;
  priceBandTags: string[] | null;
  [key: string]: unknown;
}

const verifyMeta: Record<
  string,
  'default' | 'secondary' | 'outline' | 'destructive'
> = {
  verified: 'default',
  unverified: 'secondary',
  pending: 'outline',
  disputed: 'destructive',
};

const OpportunityDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [facts, setFacts] = useState<{ title: string; objectName: string; coreFacts: string; sourceName: string; publishDate: string } | null>(null);
  const originalFacts = useRef<typeof facts>(null);
  const [savingFacts, setSavingFacts] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [item, setItem] = useState<OpportunityDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await opportunityLibraryApi.getOpportunityItem(id);
        if (!cancelled) setItem(data as unknown as OpportunityDetail);
      } catch (err) {
        logger.error('加载机会条目详情失败', err);
        if (!cancelled) setError('未找到该机会条目，可能已被删除');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void opportunityLibraryApi.getOpportunityItem(id).then(data => {
        if (!cancelled) setItem(data as unknown as OpportunityDetail);
      }).catch(err => logger.error('刷新机会条目失败', err));
    }, 20000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [id]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24 text-muted-foreground">
        <Spinner className="size-5 mr-2" />
        加载中…
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="max-w-3xl mx-auto">
        <Card>
          <CardContent className="p-10 text-center text-sm text-muted-foreground">
            {error ?? '未找到该机会条目'}
          </CardContent>
        </Card>
        <div className="mt-4">
          <Button variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeft className="size-4" />
            返回
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center gap-2 mb-6">
        <Button variant="outline" size="icon" onClick={() => navigate(-1)} aria-label="返回">
          <ArrowLeft className="size-4" />
        </Button>
        <div className="text-sm text-muted-foreground">{item.stableCode ?? '机会条目'}</div>
        <Button variant="outline" className="ml-auto" onClick={() => { originalFacts.current = { title: item.title, objectName: item.objectName || '', coreFacts: item.coreFacts || '', sourceName: item.sourceName || '', publishDate: item.publishDate?.slice(0, 10) || '' }; setFacts(originalFacts.current); }}>修正事实</Button>
        <Button variant="outline" className="text-destructive" disabled={deleting} onClick={async () => { if (!window.confirm(`确定删除条目“${item.title}”吗？可在已删除中恢复。`)) return; setDeleting(true); try { await opportunityLibraryApi.softDeleteItem(item.id); await Promise.all([client.invalidateQueries({ queryKey: ['opportunity-items'] }), client.invalidateQueries({ queryKey: ['opportunity-stats'] })]); toast.success('条目已删除，可在已删除中恢复'); navigate('/opportunity-library'); } catch { toast.error('删除失败，请重试'); setDeleting(false); } }}>删除条目</Button>
      </div>

      {facts && <form className="mb-4 grid gap-3 rounded-lg border bg-card p-5" onSubmit={async e => {
        e.preventDefault();
        if (savingFacts) return;
        setSavingFacts(true);
        try {
          const changes = Object.fromEntries(Object.entries(facts).filter(([key, value]) => originalFacts.current?.[key as keyof typeof facts] !== value).map(([key, value]) => [key, key === 'publishDate' && !value ? null : value]));
          if (!Object.keys(changes).length) { setFacts(null); return; }
          const updated = await opportunityLibraryApi.updateOpportunityItem(item.id, changes);
          setItem(current => current ? { ...current, ...updated } as unknown as OpportunityDetail : current);
          setFacts(null);
          await Promise.all([client.invalidateQueries({ queryKey: ['opportunity-items'] }), client.invalidateQueries({ queryKey: ['opportunity-stats'] })]);
          toast.success('事实已保存');
        } catch { toast.error('保存未成功，请重试'); } finally { setSavingFacts(false); }
      }}>
        {([['title', '标题'], ['objectName', '涉及对象'], ['sourceName', '来源名称'], ['publishDate', '发布日期']] as const).map(([field, label]) =>
          <label key={field} className="grid gap-1 text-sm">{label}<input className="rounded-md border p-2" type={field === 'publishDate' ? 'date' : 'text'} required={field === 'title' || field === 'sourceName'} maxLength={field === 'title' ? 500 : 255} value={facts[field]} onChange={e => setFacts({ ...facts, [field]: e.target.value })} /></label>)}
        <label className="grid gap-1 text-sm">核心事实<textarea className="rounded-md border p-2" rows={5} required value={facts.coreFacts} onChange={e => setFacts({ ...facts, coreFacts: e.target.value })} /></label>
        <div className="flex gap-2"><Button disabled={savingFacts}>保存修正</Button><Button type="button" variant="outline" disabled={savingFacts} onClick={() => setFacts(null)}>取消</Button></div>
      </form>}
      <Card className="mb-4">
        <CardContent className="p-6">
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            {item.verificationStatus && (
              <Badge variant={verifyMeta[item.verificationStatus] ?? 'secondary'}>
                {item.verificationStatus === 'verified'
                  ? '已验证'
                  : item.verificationStatus === 'unverified'
                    ? '未验证'
                    : item.verificationStatus}
              </Badge>
            )}
            {item.controlledTagging?.groups['资料类型']?.map(value => <Badge key={value} variant="secondary">{value}</Badge>)}
          </div>
          <h1 className="text-[19px] font-semibold tracking-[-0.01em] text-foreground mb-2">
            {item.title}
          </h1>
          {item.objectName && (
            <p className="text-sm text-muted-foreground">对象：{item.objectName === item.originalTitle || (item.objectName.length >= 30 && item.originalTitle?.startsWith(item.objectName)) ? item.title : item.objectName}</p>
          )}
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="text-[15px]">核心事实</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
            {item.coreFacts ?? '未披露'}
          </p>
          {(item.originalTitle || item.originalCoreFacts) && (
            <details className="text-sm text-muted-foreground">
              <summary className="cursor-pointer">查看采集原文</summary>
              {item.originalTitle && <p className="mt-3 font-medium">{item.originalTitle}</p>}
              {item.originalCoreFacts && <p className="mt-2 whitespace-pre-line leading-relaxed">{item.originalCoreFacts}</p>}
            </details>
          )}
          {item.unconfirmedItems && <div className="rounded-lg border p-3 text-sm text-muted-foreground"><strong>待核验与缺失信息</strong><p className="mt-1 whitespace-pre-line">{item.unconfirmedItems}</p></div>}
          {item.weilongImplication && (
            <div>
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1">
                卫龙启示
              </div>
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-line">
                {item.weilongImplication}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="text-[15px]">来源与时间</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">原文链接</span>
            {item.sourceUrl ? (
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary inline-flex items-center gap-1 break-all text-right"
              >
                {item.sourceName || '打开原文'}
                <ExternalLink className="size-3.5 shrink-0" />
              </a>
            ) : (
              <span>未披露</span>
            )}
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">发布时间</span>
            <span>{item.publishDate ?? item.eventDate ?? '未披露'}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">事件地域</span>
            <span>{item.eventRegion ?? '未知'}</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle className="text-[15px]">附件规范标签</CardTitle>
          {!Boolean(item.deletedAt) && <EditOpportunityTags key={item.id} id={item.id} tagging={item.controlledTagging}
            onSaved={updated => setItem(current => current?.id === updated.id ? { ...current, ...updated } as unknown as OpportunityDetail : current)} />}
        </CardHeader>
        <CardContent className="space-y-3">
          {item.bodyReadStatus && <p className="text-xs text-muted-foreground">{item.bodyReadStatus.status === 'success' ? '已读取公开正文参与打标。' : `最近一次正文读取未完成：${item.bodyReadStatus.error || '正文不可用'}；当前标签基于已有内容。`}</p>}
          <ControlledTagList tagging={item.controlledTagging} />
        </CardContent>
      </Card>
    </div>
  );
};

export default OpportunityDetailPage;
