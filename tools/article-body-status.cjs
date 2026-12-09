'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {fetchBody}=require('./public-article-body.cjs');
const dir=path.join(process.cwd(),'runtime','article-body-status');
const slots=new Map();
async function throttle(url){const host=new URL(url).hostname;const now=Date.now();const at=Math.max(now,slots.get(host)||0);slots.set(host,at+1500);if(at>now)await new Promise(r=>setTimeout(r,at-now));}
const key=url=>crypto.createHash('sha256').update(url).digest('hex');
function getStatus(url){try{return JSON.parse(fs.readFileSync(path.join(dir,key(url)+'.json'),'utf8'))}catch{return null}}
function explain(error){if(!error)return null;const e=String(error);if(/Timeout|timeout|aborted/i.test(e))return '正文加载超时或需要登录';if(/ERR_CONNECTION_RESET|fetch failed/i.test(e))return '网站连接失败';if(/429/.test(e))return '网站限流（HTTP 429）';return e.split('\n')[0].slice(0,180)}
function saveStatus(url,status,error){error=explain(error);fs.mkdirSync(dir,{recursive:true});const file=path.join(dir,key(url)+'.json'),temp=file+'.'+process.pid+'.tmp';fs.writeFileSync(temp,JSON.stringify({url,status,error:error||null,checkedAt:new Date().toISOString()}),{mode:0o600});fs.renameSync(temp,file)}
async function fetchWithStatus(url,{force=false}={}){const prior=getStatus(url);const age=prior?Date.now()-Date.parse(prior.checkedAt):Infinity;if(!force&&prior&&age<(prior.status==='success'?7:1)*86400000)return {status:'cached',body:null};try{await throttle(url);const body=await fetchBody(url);return {status:'success',body};}catch(e){saveStatus(url,'failed',e.message);return {status:'failed',error:explain(e.message),body:null}}}
module.exports={fetchWithStatus,saveStatus,getStatus};
