'use strict';
const fs = require('node:fs');
const path = require('node:path');
process.loadEnvFile(path.join(__dirname, '..', '.env'));
const dbUrl = new URL(process.env.DATABASE_URL);
if (dbUrl.hostname !== '127.0.0.1' || dbUrl.port !== '55432' || dbUrl.pathname !== '/fmcg_local') throw Error('仅允许本地数据库');
const sql = require('postgres')(dbUrl.href, { max: 1 });
const { parseArticle } = require('./foodaily-collector.cjs');
const cheerio = require('cheerio');
const { deriveControlledTags, legacyTagProjection } = require('../dist/server/server/modules/opportunity-items/controlled-tagging.js');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  try {
    const [source] = await sql`select permitted_use_scope, region from intelligence_sources where source_id='foodaily_com'`;
    if (source?.permitted_use_scope !== 'full_text_permitted') throw Error('Foodaily 正文采集未获配置许可');
    const rows = await sql`select id,stable_code,title,core_facts,original_title,original_core_facts,source_url,controlled_tagging,manual_edited_fields,category_tags,flavor_tags,ingredient_tags,region_tags,audience_tags,scenario_tags,is_lead from opportunity_items where source_name='Foodaily每日食品' and deleted_at is null order by (stable_code='OPP-2026-1254') desc,stable_code desc`;
    const backupDir = path.join(__dirname, '..', 'runtime', 'tag-policy'); fs.mkdirSync(backupDir, { recursive: true });
    const backup = path.join(backupDir, 'before-foodaily-body-' + Date.now() + '.json');
    fs.writeFileSync(backup, JSON.stringify(rows), { mode: 0o600, flag: 'wx' });
    let updated = 0, skipped = 0, failed = 0, addedLabels = 0;
    console.log(JSON.stringify({ total: rows.length, backup }));
    for (const row of rows) {
      const manual = row.manual_edited_fields || [], prior = row.controlled_tagging;
      if (manual.includes('coreFacts') || manual.includes('controlledTagging') || row.original_core_facts || !prior?.groups || !Array.isArray(prior.evidence) || prior.evidence.some(e => e.origin && e.origin !== 'automatic')) { skipped++; continue; }
      try {
        const url = new URL(row.source_url);
        if (url.origin !== 'https://www.foodaily.com' || !/^\/(?:articles|newsflashes)\/\d+$/.test(url.pathname) || url.username || url.password) { skipped++; continue; }
        const response = await fetch(url.href, { signal: AbortSignal.timeout(30000), redirect: 'error', headers: { Accept: 'text/html', 'User-Agent': 'FMCG-Workbench/1.0' } });
        if (!response.ok) { if (response.status === 429) { console.log('网站限流，停止补查'); failed++; break; } throw Error('HTTP ' + response.status); }
        const html = await response.text();
        let body;
        if (url.pathname.startsWith('/newsflashes/')) {
          const $ = cheerio.load(html); const el = $('.item-main .message pre');
          const heading = $('.item-main .title').first().text().replace(/\s+/g, ' ').trim();
          if (el.length !== 1 || heading !== row.title.trim()) throw Error('快讯正文或标题无法核对');
          body = el.text().replace(/\s+/g, ' ').trim().slice(0, 20000);
          if (body.length < 80) throw Error('快讯正文过短或不可用');
        } else body = parseArticle(html);
        const derived = deriveControlledTags({ title: row.title, coreFacts: body, sourceUrl: row.source_url, sourceRegion: source.region || undefined });
        const merged = structuredClone(prior);
        for (const ev of merged.evidence) if (ev.field === 'coreFacts') ev.field = 'originalCoreFacts';
        let added = 0;
        for (const [group, values] of Object.entries(derived.groups)) for (const value of values) {
          merged.groups[group] ||= [];
          if (merged.groups[group].includes(value)) continue;
          merged.groups[group].push(value); added++;
          merged.evidence.push(...derived.evidence.filter(e => e.group === group && e.value === value));
        }
        merged.notes = (merged.notes || []).filter(x => !x.includes('现有原文未提供足够明确的打标依据'));
        for (const note of derived.notes) if (!merged.notes.includes(note)) merged.notes.push(note);
        if (!merged.primaryMaterialType) merged.primaryMaterialType = derived.primaryMaterialType;
        const projected = legacyTagProjection(merged);
        const merge = (old, fresh) => [...new Set([...(old || []), ...fresh])];
        const res = await sql`update opportunity_items set core_facts=${body}, original_core_facts=${row.core_facts}, controlled_tagging=${sql.json(merged)}, category_tags=${merge(row.category_tags,projected.categoryTags)}, flavor_tags=${merge(row.flavor_tags,projected.flavorTags)}, ingredient_tags=${merge(row.ingredient_tags,projected.ingredientTags)}, region_tags=${merge(row.region_tags,projected.regionTags)}, audience_tags=${merge(row.audience_tags,projected.audienceTags)}, scenario_tags=${merge(row.scenario_tags,projected.scenarioTags)}, is_lead=false where id=${row.id} and core_facts=${row.core_facts} and controlled_tagging is not distinct from ${sql.json(prior)} and manual_edited_fields is not distinct from ${row.manual_edited_fields} and deleted_at is null returning stable_code`;
        if (res.length) { updated++; addedLabels += added; if (row.stable_code === 'OPP-2026-1254') console.log(JSON.stringify({ sample: row.stable_code, tags: merged.groups, bodyLength: body.length })); }
        else skipped++;
      } catch (e) { failed++; console.log(JSON.stringify({ code: row.stable_code, error: e.message })); }
      if ((updated + failed) % 10 === 0) console.log(JSON.stringify({ updated, skipped, failed, addedLabels }));
      await delay(1200);
    }
    console.log(JSON.stringify({ total: rows.length, updated, skipped, failed, addedLabels, backup }));
  } finally { await sql.end(); }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
