import { deriveControlledTags } from './controlled-tagging';
import type { ControlledTagging } from '@shared/opportunity-tagging';
export function mergeArticleBodyTags(base: ControlledTagging, body: string, title: string, sourceUrl: string): ControlledTagging {
  const derived = deriveControlledTags({ title, coreFacts: body, sourceUrl });
  for (const evidence of derived.evidence) {
    if (evidence.field !== 'coreFacts') continue;
    const values = base.groups[evidence.group] ??= [];
    if (values.includes(evidence.value)) continue;
    values.push(evidence.value);
    base.evidence.push({ ...evidence, field: 'articleBody' });
  }
  if (base.evidence.length) base.notes = base.notes.filter(n => !n.includes('现有原文未提供足够明确的打标依据'));
  for (const note of derived.notes) if (!base.notes.includes(note) && !note.includes('现有原文未提供足够明确的打标依据')) base.notes.push(note);
  if (!base.primaryMaterialType) base.primaryMaterialType = base.groups['资料类型']?.[0] ?? null;
  return base;
}
