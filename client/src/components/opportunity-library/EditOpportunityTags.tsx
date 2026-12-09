import { useState } from 'react';
import { isAxiosError } from 'axios';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { opportunityLibraryApi } from '@/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TAG_DICTIONARY, type ControlledTagging, type TagGroup } from '@shared/opportunity-tagging';
import type { OpportunityItem } from '@shared/api.interface';

type Groups = ControlledTagging['groups'];
const groups = Object.keys(TAG_DICTIONARY) as TagGroup[];

export default function EditOpportunityTags({ id, tagging, onSaved }: {
  id: string; tagging?: ControlledTagging | null; onSaved: (item: OpportunityItem) => void;
}) {
  const cache = useQueryClient();
  const [open, setOpen] = useState(false);
  const [original, setOriginal] = useState<Groups>({});
  const [draft, setDraft] = useState<Groups>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const edits = groups.map(group => ({ group, before: original[group] ?? [], values: draft[group] ?? [] }))
    .filter(({ before, values }) => JSON.stringify(before) !== JSON.stringify(values));

  function toggle(group: TagGroup, value: string) {
    setDraft(current => {
      const values = current[group] ?? [];
      return { ...current, [group]: values.includes(value) ? values.filter(v => v !== value) : [...values, value] };
    });
  }
  async function save() {
    if (saving || !edits.length) return;
    setSaving(true);
    setError('');
    try {
      const updated = await opportunityLibraryApi.updateOpportunityTags(id, edits);
      onSaved(updated);
      setOpen(false);
      await cache.invalidateQueries({ queryKey: ['opportunity-items'] });
      toast.success('标签已保存');
    } catch (err) {
      setError(isAxiosError(err) && typeof err.response?.data?.message === 'string' ? err.response.data.message : '保存失败，请重试');
      if (isAxiosError(err) && err.response?.status === 409) {
        const latest = await opportunityLibraryApi.getOpportunityItem(id).catch(() => null);
        if (latest) onSaved(latest);
      }
    } finally { setSaving(false); }
  }
  return <>
    <Button variant="outline" size="sm" onClick={() => {
      setOriginal(tagging?.groups ?? {}); setDraft(tagging?.groups ?? {}); setError(''); setOpen(true);
    }}>修改标签</Button>
    <Dialog open={open} onOpenChange={value => { if (!saving) setOpen(value); }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>修改标签</DialogTitle><DialogDescription>展开维度勾选或移除标签。资料类型的首项为主类型。</DialogDescription></DialogHeader>
        <fieldset disabled={saving} className="space-y-2">{groups.map(group =>
          <details key={group} className="rounded-md border px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium">{group}<span className="ml-2 text-xs font-normal text-muted-foreground">{draft[group]?.join('、')}</span></summary>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">{TAG_DICTIONARY[group].map(value =>
              <label key={value} className="inline-flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={draft[group]?.includes(value) ?? false} onChange={() => toggle(group, value)} />{value}
              </label>)}</div>
          </details>)}</fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter><Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>取消</Button>
          <Button disabled={saving || !edits.length} onClick={() => void save()}>{saving ? '保存中…' : '保存标签'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
