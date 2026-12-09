'use strict';
const assert = require('node:assert/strict');
const { TAG_DICTIONARY } = require('../dist/server/shared/opportunity-tagging.js');
const { getOpportunityTagEntries, CARD_TAG_GROUP_ORDER } = require('../dist/server/shared/opportunity-tag-display.js');
assert.deepEqual(new Set(CARD_TAG_GROUP_ORDER), new Set(Object.keys(TAG_DICTIONARY)));
for (const [group, values] of Object.entries(TAG_DICTIONARY)) {
  const result = getOpportunityTagEntries({ groups: { [group]: [values[0]] } });
  assert.deepEqual(result, [{ group, value: values[0] }], group + ' must be visible on cards');
}
assert.deepEqual(getOpportunityTagEntries({ groups: { '市场角色': ['媒体覆盖地区'], '地区层级': ['中国'] } }),
  [{ group: '市场角色', value: '媒体覆盖地区' }, { group: '地区层级', value: '中国' }]);
assert.deepEqual(getOpportunityTagEntries(null), []);
assert.deepEqual(getOpportunityTagEntries({ groups: { '食品品类': ['糖果', '糖果', '自创标签'] } }),
  [{ group: '食品品类', value: '糖果' }]);
console.log('卡片展示回归通过：19 组均可展示、媒体地区案例、去重和标签范围校验。');
