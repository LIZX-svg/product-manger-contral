import type { HtmlListSelector } from './feed.collector';

export interface SourceCollectionConfig {
  sourceName: string;
  accessMethod: 'rss' | 'html_list' | 'manual';
  feedUrl?: string;
  pageUrl?: string;
  htmlSelector?: HtmlListSelector;
  coveredContentTypes: string[];
  region: string;
  sourceNature: 'industry_media' | 'official_announcement' | 'research_original';
}

const williamReedCardSelector: HtmlListSelector = {
  itemSelector: 'article.card, div.card',
  titleSelector: '.card-text-headline a, h2 a, h3 a',
  linkSelector: '.card-text-headline a, h2 a, h3 a',
  summarySelector: '.card-text-info, .card-text p, p',
  dateSelector: '.card-text-date-author time, time',
};

const foodailySelector: HtmlListSelector = {
  itemSelector: '.newsflash-item, .flash-item, .news-item',
  titleSelector: 'h3 a, .title a, a.title',
  linkSelector: 'h3 a, .title a, a.title',
  summarySelector: '.summary, .desc, .excerpt',
  dateSelector: '.date, .time, .pub-date, .newsflash-time',
};

export const SOURCE_CONFIGS: SourceCollectionConfig[] = [
  {
    sourceName: 'Food Engineering & Ingredients',
    accessMethod: 'rss',
    feedUrl: 'https://fei-online.com/feed/',
    coveredContentTypes: ['加工技术', '胚体原料'],
    region: '欧美',
    sourceNature: 'industry_media',
  },
  {
    sourceName: 'PR Newswire',
    accessMethod: 'rss',
    feedUrl: 'https://www.prnewswire.com/rss/news-releases-list.rss',
    coveredContentTypes: ['企业公告', '品牌自述'],
    region: '北美',
    sourceNature: 'official_announcement',
  },
  {
    sourceName: 'NutraIngredients',
    accessMethod: 'html_list',
    pageUrl: 'https://www.nutraingredients.com/news',
    htmlSelector: williamReedCardSelector,
    coveredContentTypes: ['胚体原料', '糖与甜味', '加工技术'],
    region: '欧美',
    sourceNature: 'industry_media',
  },
  {
    sourceName: 'NutraIngredients-Asia',
    accessMethod: 'html_list',
    pageUrl: 'https://www.nutraingredients-asia.com/news',
    htmlSelector: williamReedCardSelector,
    coveredContentTypes: ['胚体原料', '糖与甜味', '加工技术'],
    region: '东南亚',
    sourceNature: 'industry_media',
  },
  {
    sourceName: 'FoodNavigator',
    accessMethod: 'html_list',
    pageUrl: 'https://www.foodnavigator.com/news',
    htmlSelector: williamReedCardSelector,
    coveredContentTypes: ['消费趋势', '零食新品', '风味口感'],
    region: '欧美',
    sourceNature: 'industry_media',
  },
  {
    sourceName: 'FoodNavigator Asia-Pacific',
    accessMethod: 'html_list',
    pageUrl: 'https://www.foodnavigator-asia.com/news',
    htmlSelector: williamReedCardSelector,
    coveredContentTypes: ['消费趋势', '零食新品', '风味口感'],
    region: '东南亚',
    sourceNature: 'industry_media',
  },
  {
    sourceName: 'Foodaily每日食品',
    accessMethod: 'html_list',
    pageUrl: 'https://www.foodaily.com/newsflashes',
    htmlSelector: foodailySelector,
    coveredContentTypes: ['零食新品', '消费趋势', '风味口感'],
    region: '中国大陆',
    sourceNature: 'industry_media',
  },
];

export const getSourceConfig = (sourceName: string): SourceCollectionConfig | undefined =>
  SOURCE_CONFIGS.find((c) => c.sourceName === sourceName);
