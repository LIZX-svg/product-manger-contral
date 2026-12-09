import { conceptLaunchChannel } from '@shared/concept-launch-channel';
import { useState } from 'react';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import { conceptSections, readSectionField, type ConceptFieldEdit, type ConceptSectionId } from '@shared/concept-sections';
import { axiosForBackend } from '@/api/client';
import type { ConceptCard } from '@/api/concepts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function ConceptSectionEditor({ concept, section, onClose, onSaved }: {
  concept: ConceptCard;
  section: ConceptSectionId | 'rename';
  onClose: () => void;
  onSaved: (concept: ConceptCard) => void;
}) {
  const renaming = section === 'rename';
  const sectionId = renaming ? 'name' : section;
  const { title, fields: sectionFields } = conceptSections[sectionId];
  const fields = renaming ? sectionFields.filter(field => field.path[0] === 'name') : sectionFields;
  const channel = section === 'channels' ? conceptLaunchChannel(concept) : undefined;
  const [original] = useState(() => Object.fromEntries(fields.map(field => [field.path.join('.'), readSectionField(concept, field)])));
  const [values, setValues] = useState(original);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const changed = Object.keys(values).filter(key => values[key].trim() !== original[key].trim());
  const canSave = changed.length > 0 && (!renaming || Boolean(values.name.trim()));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !canSave) return;
    setBusy(true);
    setError('');
    const edits: Record<string, ConceptFieldEdit> = Object.fromEntries(changed.map(key =>
      [key, { previous: original[key], value: values[key] }]));
    try {
      const { data } = await axiosForBackend.patch<ConceptCard>(`/concepts/${concept.id}/sections/${sectionId}`, { fields: edits });
      onSaved(data);
      toast.success(renaming ? '概念卡名称已更新' : '板块已保存');
      onClose();
    } catch (reason) {
      const message = isAxiosError(reason) ? reason.response?.data?.error?.message ?? reason.response?.data?.message : undefined;
      setError(typeof message === 'string' ? message : renaming ? '概念卡改名失败，请重试。' : '板块修改保存失败，请重试。');
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}>
    <DialogContent className={renaming ? 'sm:max-w-md' : 'max-h-[90dvh] overflow-y-auto sm:max-w-2xl'}>
      <DialogHeader>
        <DialogTitle>{renaming ? '修改概念卡名称' : '编辑' + title}</DialogTitle>
        <DialogDescription>{renaming ? '保存后，概念池和详情会显示新名称。' : '修改后保存到当前概念卡。'}</DialogDescription>
      </DialogHeader>
      <form className="space-y-4" onSubmit={save}>
        {fields.map(field => {
          const key = field.path.join('.');
          const props = {
            value: values[key],
            disabled: busy,
            required: field.required,
            onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
              setValues(current => ({ ...current, [key]: event.target.value })),
          };
          return <label key={key} className="grid gap-1.5 text-sm">{field.label}
            {field.kind === 'rating' ? <select {...props} className="rounded-md border bg-background p-2">
              {values[key] && !['high', 'medium', 'low'].includes(values[key]) && <option value={values[key]}>{values[key]}</option>}
              <option value="">待评估</option><option value="high">高</option><option value="medium">中</option><option value="low">低</option>
            </select> : field.kind === 'link' || field.maxLength ? <Input {...props} autoFocus={renaming} maxLength={field.maxLength ?? 6000} type={field.kind === 'link' ? 'url' : 'text'} />
              : <Textarea {...props} rows={2} maxLength={6000} placeholder={key.endsWith('.launchChannel') ? channel?.value : key.endsWith('.launchChannelNote') ? channel?.note : undefined} />}
          </label>;
        })}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>取消</Button>
          <Button type="submit" disabled={busy || !canSave}>{busy ? '正在保存…' : renaming ? '保存名称' : '保存板块'}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
