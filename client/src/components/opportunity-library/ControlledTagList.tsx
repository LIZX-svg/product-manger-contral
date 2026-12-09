import { Badge } from '@/components/ui/badge';
import { TAG_DICTIONARY, type ControlledTagging, type TagGroup } from '@shared/opportunity-tagging';
import { getOpportunityTagEntries } from '@shared/opportunity-tag-display';

export default function ControlledTagList({ tagging, compact = false }: { tagging?: ControlledTagging | null; compact?: boolean }) {
  const entries = getOpportunityTagEntries(tagging);
  if (compact) {
    const visible = entries.slice(0, 6);
    return <div className="flex flex-wrap items-center gap-1.5" aria-label="机会卡标签">
      <span className="text-[11px] text-muted-foreground">标签：</span>
      {!visible.length && <span className="text-[11px] text-muted-foreground">待补充（原文依据不足）</span>}
      {visible.map(({ group, value }) =>
        <Badge key={group + value} variant="secondary" className="font-normal text-[11px]" title={group}>{value}</Badge>)}
      {entries.length > visible.length && <span className="text-[11px] text-muted-foreground">另 {entries.length - visible.length} 项，详见详情</span>}
    </div>;
  }
  return <div className="space-y-4">
    <p className="text-xs leading-5 text-muted-foreground">标签范围：附件规范 v1。资料类型首项为主类型，其余为相关次类型。自动提取结果待人工确认；营养宣称和健康主题均不代表成品功效已证实。</p>
    {!entries.length && <p className="text-sm text-muted-foreground">暂无标签。</p>}
    {(Object.keys(TAG_DICTIONARY) as TagGroup[]).map(group => {
      const values = entries.filter(entry => entry.group === group);
      if (!values.length) return null;
      return <div key={group} className="flex items-start gap-3"><span className="w-28 shrink-0 text-xs text-muted-foreground">{group}</span>
        <div className="flex flex-wrap gap-1.5">{values.map(({ value }) => <Badge key={value} variant="outline">{value}{tagging?.manuallyAdded?.[group]?.includes(value) && <span className="ml-1 text-muted-foreground">人工</span>}</Badge>)}</div></div>;
    })}
    {!!tagging?.markets.length && <div className="space-y-1 text-xs text-muted-foreground">{tagging.markets.map((market, index) =>
      <p key={index}>{market.role}：{market.region}{market.country ? ' · ' + market.country : ''}</p>)}</div>}
    {tagging?.notes.map(note => <p key={note} className="text-xs leading-5 text-muted-foreground">{note}</p>)}
    {!!tagging?.evidence.length && <details className="text-sm">
      <summary className="cursor-pointer">查看打标依据（{tagging.evidence.length} 项）</summary>
      <div className="mt-3 space-y-3">{tagging.evidence.map((evidence, index) => <div key={index} className="rounded-md border p-3 text-xs leading-5">
        <p className="font-medium">{evidence.group} · {evidence.value}</p>
        <p className="mt-1 whitespace-pre-wrap break-words">{evidence.quote}</p>
        <p className="mt-1 text-muted-foreground">{evidence.field === 'sourceRegion' ? '来源配置中的媒体地区' : evidence.field === 'articleBody' ? '公开正文摘录' : '采集原文'} · 字符 {evidence.start}–{evidence.end} · 自动提取 · {evidence.status}</p>
      </div>)}</div>
    </details>}
  </div>;
}
