const assert=require('node:assert/strict');const {SocialCollectionService:S,parseProfile,selectedTargets}=require('./dist/server/server/modules/intelligence/social-collection.service');
const profiles={xiaohongshu:'https://www.xiaohongshu.com/user/profile/5e3ae8b60000000001008917',douyin:'https://www.douyin.com/user/MS4wLjABAAAATEST1234',weibo:'https://weibo.com/u/1234567890'};
(async()=>{for(const p of Object.keys(profiles)) {
assert.ok(parseProfile(profiles[p],p));for(const q of Object.keys(profiles))if(p!==q)assert.equal(parseProfile(profiles[q],p),null);
assert.equal(parseProfile('https://evil.com/user/MS4wLjABAAAATEST1234',p),null);
const s=Object.create(S.prototype);s.state={platforms:{[p]:{mode:'keywords',keywords:['零食新品'],profiles:[profiles[p]],validated:true,enabled:true,time:'08:00'}},jobs:[]};s.busy=new Set();s.contexts=new Map();s.save=()=>{};s.db={update:()=>({set:()=>({where:async()=>{}})})};let executed;s.execute=async j=>{executed=j};
await s.configure(p,{mode:'accounts',profiles:[profiles[p],profiles[p]],enabled:true});assert.equal(s.state.platforms[p].validated,false);assert.equal(s.state.platforms[p].enabled,true);assert.equal(s.state.platforms[p].profiles.length,1);s.start(p);assert.deepEqual(executed.profiles,[profiles[p]]);s.busy.clear();
await s.configure(p,{mode:'keywords',keywords:['山姆新品']});s.start(p);assert.equal(executed.profiles,undefined);assert.deepEqual(executed.keywords,['山姆新品']);assert.deepEqual(s.state.platforms[p].profiles,[profiles[p]]);s.busy.clear();await assert.rejects(()=>s.configure(p,{mode:'accounts',profiles:[]}));await assert.rejects(()=>s.configure(p,{mode:'bad'}));
}
assert.deepEqual(selectedTargets({mode:'keywords',keywords:['食品'],profiles:['ignore']}),{mode:'keywords',targets:['食品']});
console.log('PASS all three platforms: URL isolation, exclusive dispatch, preserved inactive inputs, revalidation and daily pending state');})().catch(e=>{console.error(e);process.exitCode=1});
