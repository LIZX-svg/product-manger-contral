export const FOOD_EDITORIAL_SECTIONS = {
  candyusa_products: {
    name: 'Candy & Snack Today 产品创新', publisher: 'National Confectioners Association',
    url: 'https://candyusa.com/cst/products/', scope: 'Product Innovations',
    region: '美国', language: 'en', timeZone: 'America/New_York',
  },
  foodanddrinktechnology_new_products: {
    name: 'Food & Drink Technology 新产品', publisher: 'Food & Drink Technology',
    url: 'https://www.foodanddrinktechnology.com/core_topic/new-products/', scope: 'New products',
    region: '英国', language: 'en', timeZone: 'Europe/London',
  },
  foodnews_kr_new_products: {
    name: 'Foodnews 韩国新品', publisher: '식품저널 Foodnews',
    url: 'https://www.foodnews.co.kr/news/articleList.html?sc_sub_section_code=S2N6&view_type=sm',
    scope: '新品（仅采集标注 신상품 或 신제품 的文章）', region: '韩国', language: 'ko', timeZone: 'Asia/Seoul',
  },
  bhbfood_food_launches: {
    name: 'BHB Food 食品发布', publisher: 'BHB Food',
    url: 'https://bhbfood.com/category/lancamentos/lancamentos-alimentos/', scope: 'Lançamentos de alimentos',
    region: '巴西', language: 'pt', timeZone: 'America/Sao_Paulo',
  },
  fnbnews_snacks_confectionery: {
    name: 'F&B News 零食和糖果', publisher: 'Food & Beverage News',
    url: 'https://www.fnbnews.com/Snacks-Confectionery', scope: 'Snacks & Confectionery',
    region: '印度', language: 'en', timeZone: 'Asia/Kolkata',
  },
  foodicon_new_products: {
    name: 'Foodicon 韩国新品', publisher: '푸드아이콘 Foodicon',
    url: 'https://foodicon.co.kr/news/articleList.html?sc_sub_section_code=S2N9&view_type=sm',
    scope: '新品（새상품）', region: '韩国', language: 'ko', timeZone: 'Asia/Seoul',
  },
  newfoodmagazine_ingredients: {
    name: 'New Food Magazine 成分与配方', publisher: 'New Food Magazine',
    url: 'https://www.newfoodmagazine.com/topics/ingredients-and-formulation',
    scope: 'Ingredients & formulation → Latest content', region: '英国', language: 'en', timeZone: 'Europe/London',
  },
} as const;

export type FoodEditorialSectionId = keyof typeof FOOD_EDITORIAL_SECTIONS;

export function foodEditorialSection(id: string | null | undefined) {
  return id && Object.hasOwn(FOOD_EDITORIAL_SECTIONS, id) ? FOOD_EDITORIAL_SECTIONS[id as FoodEditorialSectionId] : undefined;
}
