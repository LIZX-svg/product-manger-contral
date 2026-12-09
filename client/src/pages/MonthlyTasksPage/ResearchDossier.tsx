import GenerationPanel from './GenerationPanel';
import type { MonthlyRunProgress } from '@shared/monthly-research';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { conceptDestination } from './concept-destination';
import { Dialog, DialogContent, DialogTitle, DialogHeader } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { axiosForBackend } from '@/api/client';
import type { Candidate, Dossier, TopicSummary } from '@shared/monthly-research';
type Run = {
    id: string;
    status: string;
    error?: string;
    dossier: Dossier;
    summaries: TopicSummary[];
    candidates: Candidate[];
    compared?: {
        name: string;
        outcome: string;
        reason: string;
    }[];
    requested: number;
    progress?: MonthlyRunProgress['progress'];
    card_ids: (string | null)[];
    created_at: string;
    notes?: {
        at: string;
        text: string;
    }[];
};
export default function ResearchDossier({ id, close, refresh, liveRun }: {
    liveRun?: MonthlyRunProgress;
    id: string;
    close: () => void;
    refresh: () => void;
}) {
    const [runs, setRuns] = useState<Run[]>([]), [error, setError] = useState(''), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false), [note, setNote] = useState('');
    const navigate = useNavigate();
    const load = async () => { const { data } = await axiosForBackend.get<Run[]>('/concepts/research/task/' + id); setRuns(data); setLoaded(true); return data; };
    useEffect(() => { void load().catch(() => setError('底稿读取失败')); }, [id]);
    async function resume(run: string) { setBusy(true); setError(''); try {
        const {data} = await axiosForBackend.post('/concepts/research/runs/' + run + '/resume', {}, { timeout: 0 });
        refresh();
        navigate(conceptDestination(id, data.concepts.map((card: {id: string}) => card.id)));
    }
    catch {
        const updated = (await load().catch(() => [])).find(item => item.id === run);
        refresh();
        if (updated?.status !== 'awaiting_confirmation') setError(updated?.error || '未能确认生成结果，请刷新底稿查看进度。');
    }
    finally {
        setBusy(false);
    } }
    async function saveNote(run: string) { setBusy(true); try {
        await axiosForBackend.post('/concepts/research/runs/' + run + '/notes', { text: note });
        setNote('');
        await load();
    }
    catch {
        setError('修正未保存');
    }
    finally {
        setBusy(false);
    } }
    return <Dialog open onOpenChange={v => { if (!v)
        close(); }}><DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-4xl"><DialogHeader><DialogTitle>细分研究底稿</DialogTitle></DialogHeader>{error && <p role="alert">{error}</p>}
 {loaded && !runs.length && <p>此历史任务未保存新版研究底稿。</p>}{runs.map(r => <section key={r.id} className="space-y-3 border-t py-3 text-sm"><h3 className="font-semibold">{r.dossier.brief.segments.join('、')}</h3><p>扫描 {r.dossier.scanned} 条 · 命中 {r.dossier.facts.length + r.dossier.duplicates.length} 条 · 去重 {r.dossier.duplicates.length} 条 · 本期新增依据 {r.dossier.added.length} 条 · 内容变化 {r.dossier.changed.length} 条</p>
 {<GenerationPanel run={liveRun?.id === r.id ? liveRun : {id:r.id, status:r.status, requested:r.requested, available:r.candidates.length, progress:r.progress, error:r.error}} taskId={id} refresh={()=>{void load();refresh();}}/>}
 {r.error && liveRun?.status !== 'awaiting_confirmation' && <p>{r.error}</p>}{(liveRun?.id === r.id ? liveRun.status : r.status) !== 'awaiting_confirmation' && r.status !== 'complete' && <Button disabled={busy} onClick={() => void resume(r.id)}>继续本批生成</Button>}
 <details><summary>研究范围与缺口</summary><p>本月侧重：{r.dossier.brief.focus || '未指定'}</p><p>用户提供的增长依据：{r.dossier.brief.growthBasis || '未指定'}</p><p>指定资料：{r.dossier.brief.explicit.join('、') || '无'}</p><p>缺口：{r.dossier.missing.join('、') || '各主题均有资料，结论仍须核实'}</p><p>往期研究批次：{r.dossier.priorRuns.join('、') || '首次跟踪'}</p>{r.dossier.duplicates.map(d => <p key={d.code}>{d.code} → {d.retained}</p>)}</details>
 {r.summaries.map(g => <details key={g.segment + g.topic}><summary>{g.segment} · {g.topic}（{g.codes.length}）{g.reusedFrom && " · 沿用上期底稿"}</summary><p className="whitespace-pre-wrap">{g.text}</p></details>)}
 <details><summary>全部命中与最终引用</summary>{r.dossier.facts.map(f => <details key={f.code} className="ml-3 border-t py-2"><summary>{f.code} · {f.title}</summary><p>{f.source} · 来源核验 {f.verified} · {f.marketStage}</p><p>入库 {f.ingested} · 发布 {f.published || '未披露'} · 观察期 {f.period}</p><p>{f.quote}</p>{f.url && /^https?:\/\//i.test(f.url) && <a href={f.url} target="_blank" rel="noreferrer" className="text-primary underline">查看原文</a>}<p>{r.candidates.flatMap(c => c.edges.filter(e => e.code === f.code).map(e => c.name + '：' + e.basis + '（' + e.boundary + '）')).join('；') || '作为研究材料，未直接引用'}</p>{f.kind === 'opportunity' && <Link to={'/opportunity-library/' + f.id}>打开来源卡</Link>}</details>)}</details>
 <details open><summary>候选产品比较</summary><div className="overflow-x-auto"><table className="text-left"><thead><tr>{['方向', '替代选择与时刻', '熟悉体验与差异', '改选理由', '最大未知', '证据边界'].map(s => <th key={s} className="p-2">{s}</th>)}</tr></thead><tbody>{r.candidates.map((c, i) => <tr key={c.id} className="border-t">{[r.card_ids[i] ? <Link to={'/concepts/' + r.card_ids[i]}>{c.name}</Link> : c.name, c.reference + ' · ' + c.occasion, c.familiar + ' · ' + c.change, c.purchase, c.unknown, c.edges.map(e => e.code + ' ' + e.boundary).join('；')].map((cell, j) => <td key={j} className="p-2 align-top">{cell}</td>)}</tr>)}</tbody></table></div></details>
 {Boolean(r.compared?.length) && <details><summary>其余候选及取舍原因</summary>{r.compared?.map((c, i) => <p key={i}>{c.name} · {c.outcome} · {c.reason}</p>)}</details>}
 <details><summary>底稿修正及下期指定方向</summary>{r.notes?.map(n => <p key={n.at}>{n.at} · {n.text}</p>)}<label className="grid">修正事实、标杆或候选方向<textarea className="border p-2" value={note} onChange={e => setNote(e.target.value)}/></label><Button disabled={busy || !note.trim()} onClick={() => void saveNote(r.id)}>保存修正</Button></details></section>)}</DialogContent></Dialog>;
}
