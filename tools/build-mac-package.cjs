'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
process.loadEnvFile(path.join(process.cwd(),'.env'));
const src=process.cwd(), root=path.dirname(src), old=path.join(root,'Mac部署包_20261110','fmcg-workbench');
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).replaceAll('-','');
const stamp=day+'_'+crypto.randomBytes(3).toString('hex');const stage=path.join(root,'Mac部署包_'+stamp),app=path.join(stage,'fmcg-workbench');
fs.mkdirSync(app,{recursive:true});
for(const dir of ['client','server','shared','config','tools','uploads'])if(fs.existsSync(path.join(src,dir)))fs.cpSync(path.join(src,dir),path.join(app,dir),{recursive:true,errorOnExist:true});
for(const file of ['package.json','package-lock.json','nest-cli.json','postcss.config.js','tailwind.config.js','tsconfig.app.json','tsconfig.build.json','tsconfig.json','tsconfig.node.json','tsconfig.server.json','vite.config.ts','.env.example'])fs.copyFileSync(path.join(src,file),path.join(app,file));
for(const dir of ['bergamot-models','intelligence','article-body-status','benchmark-research']){const from=path.join(src,'runtime',dir);if(fs.existsSync(from))fs.cpSync(from,path.join(app,'runtime',dir),{recursive:true});}
const cooldown=path.join(src,'runtime','candy-rpa','cooldown.json');if(fs.existsSync(cooldown)){fs.mkdirSync(path.join(app,'runtime','candy-rpa'),{recursive:true});fs.copyFileSync(cooldown,path.join(app,'runtime','candy-rpa','cooldown.json'));}
for(const file of ['安装Mac.command','启动Mac.command','docker-compose.yml'])fs.writeFileSync(path.join(app,file),fs.readFileSync(path.join(old,file),'utf8').replace(/\r\n/g,'\n'));
let setup=fs.readFileSync(path.join(old,'tools','setup-mac.cjs'),'utf8').replace(/\r\n/g,'\n');setup=setup.replace('网页自动采集已启用：北京时间 01:00 至 21:00 每两小时；请确保 Mac 不休眠且平台保持运行。','网页自动采集已启用，时间和回查日期以机会储备库页面中的设置为准；请确保 Mac 不休眠且平台保持运行。');fs.writeFileSync(path.join(app,'tools','setup-mac.cjs'),setup);
const ai={};for(const key of ['OPENAI_API_KEY','OPENAI_BASE_URL','OPENAI_MODEL']){const value=process.env[key]?.trim();if(!value||/[\r\n]/.test(value))throw Error('AI 配置不完整：'+key);ai[key]=value;}
fs.writeFileSync(path.join(app,'ai-config.local.json'),JSON.stringify(ai,null,2),{mode:0o600,flag:'wx'});
const db=new URL(process.env.DATABASE_URL);if(db.hostname!=='127.0.0.1'||db.port!=='55432'||db.pathname!=='/fmcg_local')throw Error('数据库不是预期的本机来源');
fs.mkdirSync(path.join(app,'database'),{recursive:true});fs.copyFileSync(path.join(src,'database','monthly-research.sql'),path.join(app,'database','monthly-research.sql'));
fs.copyFileSync(path.join(src,'月度研究运行与验收.md'),path.join(app,'月度研究运行与验收.md'));
const dump=path.join(app,'database','business.dump');
const pg='C:\\Users\\admin\\.codex\\visualizations\\2026\\11\\03\\01a1a0b1-f216-7d00-b891-82b24ed25cde\\fmcg-local\\postgresql\\pgsql\\bin\\pg_dump.exe';
const env={...process.env,PGHOST:db.hostname,PGPORT:db.port,PGUSER:decodeURIComponent(db.username),PGPASSWORD:decodeURIComponent(db.password),PGDATABASE:decodeURIComponent(db.pathname.slice(1))};
const result=cp.spawnSync(pg,['--format=custom','--no-owner','--no-privileges','--file',dump],{env,encoding:'utf8'});if(result.error||result.status!==0)throw Error('数据库快照导出失败：'+(result.stderr||result.error?.message||''));
console.log(JSON.stringify({stage,app,dump,bytes:fs.statSync(dump).size,aiConfigured:true}));
