/** Render legacy prose conservatively: a listing or current availability needs explicit evidence. */
export function availabilitySummary(value?: string | null): string {
  const text=(value || '').replace(/\s+/g,' ').trim();
  if (!text) return '上市待确认；在售待确认';
  const clauses=text.split(/[；;。\n]/).map(x=>x.trim()).filter(Boolean);
  let listed: 'yes'|'no'|'unknown'='unknown', selling: 'yes'|'no'|'unknown'='unknown';
  for (const clause of clauses) {
    const uncertainSale=/(?:未确认|无法确认|尚未确认|不能确认|证据不足|待核实|待确认|未找到|未发现|不能据此|无法判断).{0,24}(?:在售|售卖|销售|出售|停售)|(?:在售|售卖|销售|停售).{0,20}(?:证据不足|未确认|待核实|待确认|无法确认)/i.test(clause);
    if (!uncertainSale && /^(?:停售|已下架|停售或下架)$|(?:已停售|已经停售|已停止销售|已下架|停止售卖|不再销售)/.test(clause)) selling='no';
    else if (!uncertainSale && !/(?:不可|无法|未能|未明确|未证实|不能|不一定|是否|尚不能|尚无).{0,12}(?:购买|配送|加入购物车|现货|在售)/.test(clause) && /^(?:在售|有售)$|(?:当前在售|目前在售|正常在售|仍在售|正在销售|销售中|在售中|渠道有售|目前有售|可加入购物车|可添加购物车|可购买|可配送|现货)/.test(clause)) selling='yes';
    const uncertainLaunch=/(?:未|尚未|无法|不能|未能|计划|预计|待).{0,12}(?:上市|推出)|(?:上市|推出).{0,12}(?:未确认|无法确认|待核实|待确认)/.test(clause);
    if (/(?:尚未上市|尚未推出|明确未上市)/.test(clause) && !/(?:无法确认|未能确认|不确定|无法判断).{0,12}(?:尚未|未上市)/.test(clause)) listed='no';
    else if (!uncertainLaunch && /(?:已上市|已经上市|正式上市|陆续上市|上市改版|上市销售|上市时间为|上市于|推出该产品|(?:\d{4}年\d{1,2}月).{0,8}(?:上市|推出))/.test(clause)) listed='yes';
  }
  if (selling==='yes') listed='yes';
  return `${listed==='yes'?'已上市':listed==='no'?'尚未上市':'上市待确认'}；${selling==='yes'?'在售':selling==='no'?'停售或下架':'在售待确认'}`;
}
/** Only link plausible individual retail/product detail pages, not news, searches or product lists. */
export function productDetailLink(...urls: Array<string | null | undefined>): string | null {
  for(const raw of urls){try{const u=new URL(raw||'');if(!/^https?:$/.test(u.protocol)||u.username||u.password)continue;const host=u.hostname.toLowerCase(), path=u.pathname.toLowerCase();
    if (/\.(?:pdf|jpe?g|png|webp)$/i.test(path)||/\/(?:news|articles?|search|category|categories|collections)(?:\/|$)/i.test(path))continue;
    if ((host==='item.jd.com' && /^\/\d+\.html$/.test(path)) || (/^(?:detail\.tmall\.com|item\.taobao\.com)$/.test(host)&&/item\.htm/.test(path)&&u.searchParams.has('id')) || /\/(?:products?|items?|goods|pdp|shop\/p|product\/detail)\/[a-z0-9%_-]+/i.test(path) || /\/p\/\d+/i.test(path) || (host.endsWith('s3.com.tw') && /\/pdcontent\.aspx$/i.test(path) && u.searchParams.has('yano')))return u.href;
  }catch{ /* ignore invalid URL */ }}return null;
}
export function cleanSalesText(text?: string | null): string {
 return (text || '').replace(/\s*\(?\[[^\]]+\]\(https?:\/\/[^)]+\)\)?/g,'').replace(/\*\*/g,'').trim();
}
