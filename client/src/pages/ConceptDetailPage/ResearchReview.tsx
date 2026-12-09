import { useState, type ReactNode } from 'react';
import OpportunityGraph from './OpportunityGraph';
import { researchOpportunityGraph } from '@shared/opportunity-graph';
import { isSignalVerifyStatus, SIGNAL_VERIFY_STATUS_LABELS } from '@shared/api.interface';
import { Link } from 'react-router-dom';
import { axiosForBackend } from '@/api/client';
import { Button } from '@/components/ui/button';
import type { ConceptCard } from '@/api/concepts';
import { claimLabels, type CardResearch } from '@shared/monthly-research';
export function ResearchSummary({ research: r, editAction }: {
    research: CardResearch;
    editAction?: ReactNode;
}) {
    const c = r.candidate;
    const fields = [['细分进入理由', c.entry], ['参照产品或替代选择', c.reference], ['保留的体验', c.familiar], ['核心差异 · 研发目标', c.change], ['改选理由 · 市场假设', c.purchase], ['最先验证', c.test]];
    return <section className="mb-5 space-y-3 rounded-xl border bg-card p-5"><div className="flex items-center justify-between gap-3"><h2 className="font-semibold">本期提案依据</h2>{editAction}</div><dl className="grid gap-3 sm:grid-cols-2">{fields.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm">{value}</dd></div>)}</dl></section>;
}
export function ResearchReview({ id, name, research: r, onSaved }: {
    id: string;
    name: string;
    research: CardResearch;
    onSaved: (c: ConceptCard) => void;
}) {
    const [busy, setBusy] = useState(false), [error, setError] = useState('');
    const { graph, factsByCode, relations } = researchOpportunityGraph(name, r);
    async function replace() {
        if (!window.confirm('替换这一张卡的产品方向？当前版本和评审记录将存入历史。'))
            return;
        setBusy(true);
        setError('');
        try {
            await axiosForBackend.post('/concepts/' + id + '/replace-direction', {}, { timeout: 0 });
            onSaved((await axiosForBackend.get('/concepts/' + id)).data);
        }
        catch {
            setError('替换未完成，可在月度任务的研究底稿中查看进度。');
        }
        finally {
            setBusy(false);
        }
    }
    return <div className="space-y-4 text-sm"><OpportunityGraph graph={graph} showEvidenceLabels />
  {relations.length > 0 && <details><summary className="cursor-pointer text-muted-foreground">查看关联资料的支持与边界</summary><div className="mt-3 space-y-3">
    {relations.map(edge => {
        const fact = factsByCode.get(edge.code);
        return <div key={edge.claim + edge.code} className="rounded-lg border p-3">
          <p className="font-medium">{edge.relation} · {claimLabels[edge.claim]} · {fact?.kind === 'opportunity' ? <Link className="text-primary hover:underline" to={'/opportunity-library/' + fact.id}>{edge.code} {fact.title}</Link> : [edge.code, fact?.title].join(' ')}</p>
          <p className="mt-1 text-muted-foreground">依据：{edge.basis}</p>
          <p className="mt-1 text-muted-foreground">适用边界：{edge.boundary}</p>
          <p className="mt-1 text-muted-foreground">来源核验：{fact && isSignalVerifyStatus(fact.verified) ? SIGNAL_VERIFY_STATUS_LABELS[fact.verified] : fact?.verified || '未知'}</p>
          {fact?.quote && <p className="mt-1 text-muted-foreground">来源事实摘录：{fact.quote}</p>}
          {fact?.url && /^https?:\/\//i.test(fact.url) && <a className="text-primary" href={fact.url} target="_blank" rel="noreferrer">原文链接</a>}
        </div>;
    })}
  </div></details>}
  <Button variant="outline" disabled={busy} onClick={replace}>替换本卡方向</Button>{error && <p role="alert">{error}</p>}</div>;
}
