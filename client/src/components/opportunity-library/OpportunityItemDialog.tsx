import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { opportunityLibraryApi } from '@/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Spinner } from '@/components/ui/spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { SOURCE_NATURES, SOURCE_NATURE_LABELS, VERIFICATION_STATUS_LABELS, VERIFICATION_STATUSES } from '@shared/api.interface';
import type { CreateOpportunityItemRequest, ContentType, SourceNature, VerificationStatus } from '@shared/api.interface';
import { errorMessage, safeUrl } from './dashboard-utils';

const selectClass = 'h-10 w-full rounded-md border border-input bg-background px-3 text-sm';
const emptyForm = {
  title: '', contentType: 'product_concept' as ContentType, coreFacts: '', objectName: '',
  sourceName: '', sourceUrl: '', sourceNature: 'industry_media' as SourceNature,
  region: '中国', publishDate: '', eventDate: '',
  verificationStatus: 'unverified' as VerificationStatus, unconfirmedItems: '', weilongImplication: '',
};

export default function OpportunityItemDialog() {
  const navigate = useNavigate();
  const [manual, setManual] = useState(false);
  const [link, setLink] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (body: CreateOpportunityItemRequest) => opportunityLibraryApi.createOpportunityItem(body),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['opportunity-items'] }),
        client.invalidateQueries({ queryKey: ['opportunity-stats'] }),
      ]);
      toast.success('机会条目已补充，统计与列表已更新');
      setOpen(false); setForm(emptyForm); setError('');
    },
    onError: e => setError(errorMessage(e, '补充条目失败，请稍后重试')),
  });
  const fromLink = useMutation({
    mutationFn: opportunityLibraryApi.importOpportunityLink,
    onError: e => setError(errorMessage(e, '网页读取失败，请重试')),
    onSuccess: async item => {
      await Promise.all([client.invalidateQueries({ queryKey: ['opportunity-items'] }), client.invalidateQueries({ queryKey: ['opportunity-stats'] })]);
      setOpen(false);
      navigate('/opportunity-library/' + item.id);
    },
  });
  function field<K extends keyof typeof form>(key: K, value: typeof form[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }
  function submit(event: React.FormEvent) {
    event.preventDefault(); setError('');
    if (!form.title.trim() || !form.coreFacts.trim() || !form.sourceName.trim()) {
      setError('请填写条目标题、核心事实和来源名称。'); return;
    }
    if (form.sourceUrl && !safeUrl(form.sourceUrl)) { setError('来源链接须为有效的 http 或 https 网址。'); return; }
    mutation.mutate({
      ...form, title: form.title.trim(), coreFacts: form.coreFacts.trim(), sourceName: form.sourceName.trim(),
      sourceUrl: form.sourceUrl.trim(), objectName: form.objectName.trim() || form.title.trim().slice(0, 255),
      publishDate: form.publishDate || null, eventDate: form.eventDate || null,
      unconfirmedItems: form.unconfirmedItems.trim() || (form.sourceUrl ? '' : '尚未补充原始来源链接，需后续核验。'),
    });
  }
  return <>
    <Button onClick={() => { setError(''); setManual(false); setLink(''); setOpen(true); }}><Plus className="size-4" />补充条目</Button>
    <Dialog open={open} onOpenChange={value => { if (!mutation.isPending && !fromLink.isPending) setOpen(value); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>补充机会条目</DialogTitle><DialogDescription>粘贴商品详情或新品发布链接，生成后可在详情页修正事实。</DialogDescription></DialogHeader>
        {!manual ? <form className="space-y-4" onSubmit={e => { e.preventDefault(); setError(''); fromLink.mutate(link.trim()); }}>
          <label className="grid gap-2 text-sm">原文链接<Input type="url" autoFocus required value={link} placeholder="https://…" disabled={fromLink.isPending} onChange={e => setLink(e.target.value)} /></label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter><Button type="button" variant="ghost" disabled={fromLink.isPending} onClick={() => { setManual(true); setError(''); }}>手动填写</Button>
            <Button disabled={fromLink.isPending || !link.trim()}>{fromLink.isPending ? '正在读取网页…' : '生成条目'}</Button></DialogFooter>
        </form> : <form onSubmit={submit} className="space-y-4">
          {error && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive break-words">{error}</p>}
          <label className="grid gap-1.5 text-sm font-medium">条目标题 *<Input autoFocus required maxLength={500} value={form.title} onChange={e => field('title', e.target.value)} placeholder="例如：某品牌推出高纤维脆片" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="text-xs text-muted-foreground">资料类型将按附件规范从原文自动识别。</p>
            <label className="grid gap-1.5 text-sm font-medium">涉及对象<Input value={form.objectName} onChange={e => field('objectName', e.target.value)} placeholder="品牌、产品或原料；可稍后补充" maxLength={255} /></label>
          </div>
          <label className="grid gap-1.5 text-sm font-medium">核心事实 *<Textarea required rows={4} value={form.coreFacts} onChange={e => field('coreFacts', e.target.value)} placeholder="写清发生了什么；推断或假设请单独标注。" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium">来源名称 *<Input required value={form.sourceName} onChange={e => field('sourceName', e.target.value)} maxLength={255} placeholder="发布机构或网站名称" /></label>
            <label className="grid gap-1.5 text-sm font-medium">来源性质<select className={selectClass} value={form.sourceNature} onChange={e => field('sourceNature', e.target.value as SourceNature)}>{SOURCE_NATURES.map(v => <option key={v} value={v}>{SOURCE_NATURE_LABELS[v]}</option>)}</select></label>
          </div>
          <label className="grid gap-1.5 text-sm font-medium">原文链接<Input type="url" value={form.sourceUrl} onChange={e => field('sourceUrl', e.target.value)} placeholder="https://…；暂缺时在待核验项说明" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium">报告／文章发布日期<Input type="date" value={form.publishDate} onChange={e => field('publishDate', e.target.value)} /></label>
            <label className="grid gap-1.5 text-sm font-medium">事件发生日期<Input type="date" value={form.eventDate} onChange={e => field('eventDate', e.target.value)} /></label>
            <label className="grid gap-1.5 text-sm font-medium">地区<Input value={form.region} onChange={e => field('region', e.target.value)} /></label>
            <label className="grid gap-1.5 text-sm font-medium">核验状态<select className={selectClass} value={form.verificationStatus} onChange={e => field('verificationStatus', e.target.value as VerificationStatus)}>{VERIFICATION_STATUSES.map(v => <option key={v} value={v}>{VERIFICATION_STATUS_LABELS[v]}</option>)}</select></label>
          </div>
          <p className="text-xs text-muted-foreground">标签由标题和原文事实自动提取，仅使用附件《新品提案资料标签与引用规范》中的词；缺少依据时留空。</p>
          <label className="grid gap-1.5 text-sm font-medium">机会启示／研究假设<Textarea rows={2} value={form.weilongImplication} onChange={e => field('weilongImplication', e.target.value)} placeholder="说明可能的产品启示，避免将假设写成事实。" /></label>
          <label className="grid gap-1.5 text-sm font-medium">待核验事项<Textarea rows={2} value={form.unconfirmedItems} onChange={e => field('unconfirmedItems', e.target.value)} /></label>
          <DialogFooter><Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => setOpen(false)}>取消</Button><Button type="submit" disabled={mutation.isPending}>{mutation.isPending && <Spinner className="size-4" />}保存条目</Button></DialogFooter>
        </form>}
      </DialogContent>
    </Dialog>
  </>;
}
