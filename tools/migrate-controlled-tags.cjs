'use strict';
const fs = require('node:fs');
const path = require('node:path');
process.loadEnvFile(path.join(__dirname, '..', '.env'));
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '55432' || url.pathname !== '/fmcg_local') throw new Error('仅允许处理本地工作台');
const { deriveControlledTags, legacyTagProjection, assertAllowedLegacyTags } = require('../dist/server/server/modules/opportunity-items/controlled-tagging.js');
const sql = require('postgres')(url.href, { max: 1 });
const fields = { categoryTags: 'category_tags', flavorTags: 'flavor_tags', ingredientTags: 'ingredient_tags', regionTags: 'region_tags',
  audienceTags: 'audience_tags', scenarioTags: 'scenario_tags', channelTags: 'channel_tags', priceBandTags: 'price_band_tags' };
(async () => {
  try {
    const sources = await sql`select source_name,region from intelligence_sources`;
    const regions = new Map(sources.map(source => [source.source_name, source.region]));
    const rows = await sql`select * from opportunity_items order by id`;
    const changes = rows.filter(row => !row.manual_edited_fields.includes('controlledTagging')).map(row => {
      const tagging = deriveControlledTags({ title: row.title, coreFacts: row.core_facts, sourceName: row.source_name,
        sourceUrl: row.source_url, sourceRegion: regions.get(row.source_name),
        originalTitle: row.manual_edited_fields.includes('title') ? null : row.original_title,
        originalCoreFacts: row.manual_edited_fields.includes('coreFacts') ? null : row.original_core_facts });
      const tags = legacyTagProjection(tagging);
      assertAllowedLegacyTags(tags);
      return { row, tagging, tags };
    });
    const oldValues = new Set();
    for (const row of rows) for (const column of Object.values(fields)) for (const value of row[column] || []) oldValues.add(value);
    console.log(JSON.stringify({ rows: rows.length, active: rows.filter(row => !row.deleted_at).length, oldValues: [...oldValues],
      tagged: changes.filter(change => Object.keys(change.tagging.groups).length).length,
      multiObject: changes.filter(change => change.tagging.notes.some(note => note.includes('多个对象'))).length }));
    if (!process.argv.includes('--apply')) { console.log('只预览，未修改数据。'); return; }
    const backup = path.join(__dirname, '..', 'runtime', 'tag-policy', 'before-' + Date.now() + '.json');
    fs.mkdirSync(path.dirname(backup), { recursive: true });
    fs.writeFileSync(backup, JSON.stringify({ sources, rows }, null, 2));
    await sql.begin(async tx => {
      await tx`alter table opportunity_items add column if not exists controlled_tagging jsonb`;
      for (const { row, tagging, tags } of changes) {
        await tx`update opportunity_items set controlled_tagging=${tx.json(tagging)},
          category_tags=${tags.categoryTags},flavor_tags=${tags.flavorTags},ingredient_tags=${tags.ingredientTags},
          region_tags=${tags.regionTags},audience_tags=${tags.audienceTags},scenario_tags=${tags.scenarioTags},
          channel_tags=${tags.channelTags},price_band_tags=${tags.priceBandTags},
          manual_edited_fields=${row.manual_edited_fields.filter(key => !Object.keys(fields).includes(key) && key !== 'controlledTagging')}
          where id=${row.id} and not ('controlledTagging' = any(manual_edited_fields))`;
      }
    });
    console.log(JSON.stringify({ applied: changes.length, backup }));
  } finally { await sql.end(); }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
