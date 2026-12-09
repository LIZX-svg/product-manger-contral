'use strict';
const fs=require('fs'),path=require('path');
process.loadEnvFile(path.join(__dirname,'..','.env'));
const url=new URL(process.env.DATABASE_URL);if(url.hostname!=='127.0.0.1'||url.port!=='55432'||url.pathname!=='/fmcg_local')throw Error('仅允许本地数据库');
const sql=require('postgres')(url.href,{max:1});
(async()=>{try{
 const rows=await sql`select id,stable_code,controlled_tagging,category_tags from opportunity_items where controlled_tagging->'groups'->'食品品类' @> '["饮料"]'::jsonb or category_tags @> array['饮料']::text[]`;
 const dir=path.join(__dirname,'..','runtime','tag-policy');fs.mkdirSync(dir,{recursive:true});const backup=path.join(dir,'before-remove-beverage-'+Date.now()+'.json');fs.writeFileSync(backup,JSON.stringify(rows),{mode:0o600,flag:'wx'});
 let updated=0;
 await sql.begin(async tx=>{for(const row of rows){
  const tagging=row.controlled_tagging ? structuredClone(row.controlled_tagging) : null;
  if(tagging?.groups?.['食品品类']){tagging.groups['食品品类']=tagging.groups['食品品类'].filter(x=>x!=='饮料');if(!tagging.groups['食品品类'].length)delete tagging.groups['食品品类'];}
  if(Array.isArray(tagging?.evidence)){const indices=new Map(),kept=[];tagging.evidence.forEach((e,i)=>{if(e.group==='食品品类'&&e.value==='饮料')return;indices.set(i,kept.length);kept.push(e)});tagging.evidence=kept;if(Array.isArray(tagging.markets))tagging.markets=tagging.markets.map(m=>({...m,evidenceIndex:indices.has(m.evidenceIndex)?indices.get(m.evidenceIndex):m.evidenceIndex}));}
  const result=await tx`update opportunity_items set controlled_tagging=${tagging ? tx.json(tagging) : null},category_tags=${(row.category_tags||[]).filter(x=>x!=='饮料')} where id=${row.id} and controlled_tagging is not distinct from ${row.controlled_tagging ? tx.json(row.controlled_tagging) : null} and category_tags is not distinct from ${row.category_tags} returning id`;
  if(!result.length)throw Error('标签在处理期间被修改，已回滚，请重试');updated++;
 }});
 console.log(JSON.stringify({updated,backup}));
}finally{await sql.end()}})().catch(e=>{console.error(e.message);process.exitCode=1});
