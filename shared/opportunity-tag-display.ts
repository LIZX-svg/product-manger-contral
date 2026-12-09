import { TAG_DICTIONARY, type ControlledTagging, type TagGroup } from './opportunity-tagging';

const priority: TagGroup[] = ['资料类型', '食品品类', '产品形态', '风味', '口感', '营养与功能原料', '营养宣称', '健康主题', '产品阶段', '创新类型'];
export const CARD_TAG_GROUP_ORDER: TagGroup[] = [
  ...priority, ...(Object.keys(TAG_DICTIONARY) as TagGroup[]).filter(group => !priority.includes(group)),
];

export function getOpportunityTagEntries(tagging?: ControlledTagging | null) {
  return CARD_TAG_GROUP_ORDER.flatMap(group =>
    (tagging?.groups[group] ?? []).filter((value, index, values) =>
      (TAG_DICTIONARY[group] as readonly string[]).includes(value) && values.indexOf(value) === index,
    ).map(value => ({ group, value })));
}
