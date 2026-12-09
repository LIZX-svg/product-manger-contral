'use strict';
const assert = require('node:assert/strict');
const { isMainlandProductSource, parseBenchmarkResponse } = require('../dist/server/server/modules/concepts/benchmark-research');
assert(isMainlandProductSource('https://item.jd.com/123456.html'));
assert(isMainlandProductSource('https://www.foodaily.com/new_products/3510'));
assert(isMainlandProductSource('https://www.foodaily.com/articles/1234'));
assert(isMainlandProductSource('https://www.foodtalks.cn/news/12345'));
assert(isMainlandProductSource('https://item.jd.com/product/test_123.html'));
assert(!isMainlandProductSource('https://www.jd.com/hprm/search.html'));
assert(!isMainlandProductSource('https://www.yami.com/us/zh/p/item'));
assert(!isMainlandProductSource('https://brand.com.cn/image.png'));
const text = '国内产品：品牌A单品\n国内相似点：乳品\n国内差异：规格不同\n国内来源：https://item.jd.com/123456.html\n海外产品：Brand B\n海外相似点：奶酪\n海外差异：口味不同\n海外来源：https://example.com/product/b';
const data = { output: [{ content: [{ type: 'output_text', text, annotations: [{ type: 'url_citation', url: 'https://item.jd.com/123456.html' }, { type: 'url_citation', url: 'https://example.com/product/b' }] }] }] };
assert.equal(parseBenchmarkResponse(data).domestic.product, '品牌A单品');
assert.equal(parseBenchmarkResponse(data).global.product, 'Brand B');
data.output[0].content[0].annotations = [];
assert.equal(parseBenchmarkResponse(data).domestic, null);
assert.equal(parseBenchmarkResponse(data).global, null);
console.log('竞品来源校验及无引用拒绝测试通过。');
const {readSalesCandidate} = require('../dist/server/server/modules/concepts/benchmark-research');
const source = 'https://example.com/product?id=42';
const result = {
  output: [{type:'web_search_call'}, {content:[{
    type:'output_text',
    text:'层级：单品｜说明：品牌A的果冻已售764件。｜原文：764 sold｜数值：764｜来源：' + source,
    annotations:[{type:'url_citation',url:source + '&utm_source=news'}],
  }]}],
};
assert.equal(readSalesCandidate(result).metric, '764');
const part = result.output[1].content[0];
part.annotations[0].url = source.replace('42', '43');
assert.equal(readSalesCandidate(result), null);
part.annotations[0].url = source;
part.text = '层级：单品｜说明：售价19元，销量未披露。｜原文：售价19元｜数值：19元｜来源：' + source;
assert.equal(readSalesCandidate(result), null);
console.log('销量字段、商品网址及价格排除测试通过。');
const { availabilitySummary } = require('../dist/server/shared/benchmark-display');
assert.equal(availabilitySummary('已上市；在售'), '已上市；在售');
assert.equal(availabilitySummary('已上市；无法确认是否可购买'), '已上市；在售待确认');
assert(isMainlandProductSource('https://www.foodaily.com/index.php/new_products/1559'));
assert(isMainlandProductSource('https://www.foodtalks.cn/product/5819'));
const manufacturer = 'https://www.fengxiang.com/index/product/details/id/3/tab/0.html';
const support = 'https://www.fengxiang.com/index/news/details/id/948/tab/0.html';
function responseFor(lines, urls) {
  return {output:[{type:'web_search_call'},{content:[{type:'output_text', text:lines.join('\n'), annotations:urls.map(url=>({type:'url_citation',url}))}]}]};
}
const domesticLines = ['国内产品：优形鸡肉蛋白棒','国内相似点：鸡胸肉制成的即食棒','国内来源：([品牌官网]('+manufacturer+'))','国内大陆依据：中国大陆零售市场推出该产品','国内大陆依据来源：'+support];
assert.equal(parseBenchmarkResponse(responseFor(domesticLines,[manufacturer])).domestic,null);
assert.equal(parseBenchmarkResponse(responseFor(domesticLines,[manufacturer,support])).domestic.product,'优形鸡肉蛋白棒');
const { researchBenchmarks } = require('../dist/server/server/modules/concepts/benchmark-research');
const axios=require('axios');
async function testSeparateSearch(){
  const saved=axios.post, key=process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY='fixture';
  let domestic=0,global=0;
  axios.post=async (_url,options)=>{
    if(options.input.startsWith('中国大陆')){
      domestic++;
      return {data:responseFor(domestic===2?domesticLines:[],[manufacturer,support])};
    }
    global++;
    return {data:responseFor(['海外产品：Global chicken snack','海外相似点：鸡肉零食','海外来源：https://example.com/products/chicken'],['https://example.com/products/chicken'])};
  };
  try{
    const found=await researchBenchmarks({name:'便携鸡肉条'},{domestic:{product:'',source:''},global:{product:'',source:''}});
    assert.equal(found.domestic.product,'优形鸡肉蛋白棒');assert.ok(found.global);assert.deepEqual([domestic,global],[2,1]);
    const limit=new AbortController();
    axios.post=async (_url,options,config)=>{
      assert.equal(config.signal,limit.signal);
      if(options.input.startsWith('中国大陆')) return {data:responseFor(domesticLines,[manufacturer,support])};
      return new Promise((_,reject)=>config.signal.addEventListener('abort',()=>reject(Error('超时')),{once:true}));
    };
    const current=researchBenchmarks({name:'便携鸡肉条'},{domestic:{product:'',source:''},global:{product:'',source:''}},limit.signal);
    limit.abort();
    const bounded=await current;
    assert.equal(bounded.domestic.product,'优形鸡肉蛋白棒');
    assert.deepEqual(bounded.failedMarkets,['global']);
    console.log('国内独立补查、跨域引用、既有状态及检索超时保留已命中市场回归通过。');
  }finally{axios.post=saved;if(key===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=key;}
}
testSeparateSearch().catch(e=>{console.error(e.message);process.exitCode=1;});
