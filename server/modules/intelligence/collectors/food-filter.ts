/**
 * 食品相关性过滤器
 * 基于关键词匹配，不需要 AI
 * 支持中文、英文、日文三语种食品关键词
 */

const JAPANESE_STRONG_FOOD_KEYWORDS: readonly string[] = [
  'スナック', '菓子', 'お菓子', 'チョコレート', 'チョコ', 'ガム',
  'キャンディ', 'グミ', 'ゼリー', 'クッキー', 'ビスケット',
  'ポテトチップス', 'チップス', 'コーンスナック', 'ポテトスナック',
  'グミキャンディ', 'チョコレート菓子', 'ビスケットクッキー', '米菓',
  '和菓子', '洋菓子', 'せんべい', 'あられ', 'おかき', 'ようかん',
  'まんじゅう', '大福', 'もち', '団子', 'みたらし',
  'パン', 'ベーカリー', '食パン', '菓子パン',
  '冷凍食品', '冷凍', '即席麺', 'インスタントラーメン',
  'ラーメン', 'うどん', 'そば', 'パスタ', 'スパゲッティ',
  'カレー', 'シチュー', 'スープ', 'レトルト',
  '飲料', 'ドリンク', 'ジュース', 'お茶', 'コーヒー', '炭酸飲料',
  'エナジードリンク', 'エナジー', '乳飲料', '清涼飲料', 'ミネラルウォーター',
  'サイダー', 'ソーダ', 'スポーツドリンク',
  '乳製品', 'ヨーグルト', '牛乳', 'チーズ', 'アイスクリーム', 'アイス',
  'バター', 'チーズケーキ',
  'プロテイン', 'プロテインバー', '植物由来', 'ヴィーガン', 'ビーガン',
  '機能性食品', 'サプリメント', '栄養補助食品', '栄養機能食品',
  'プロバイオティクス', '乳酸菌', 'ビフィズス菌', 'コラーゲン',
  '食物繊維', 'たんぱく質', 'タンパク質', 'ビタミン', 'ミネラル',
  '鉄分', 'カルシウム', '亜鉛',
  '原材料', '添加物', '添加物不使用', '甘味料', '香料', '無糖', '低糖',
  'ゼロシュガー', 'シュガーレス', '甘さ控えめ', '代用糖',
  '調味料', 'だし', '醤油', '味噌', '塩', '酢', '醗酵', '発酵',
  'グルテンフリー', '低糖質', '糖質オフ', '糖質制限', '低カロリー',
  'オーガニック', '有機', '無添加', '自然派',
  '離乳食', 'ベビーフード', '介護食',
  'ナッツ', 'アーモンド', 'くるみ', 'カシューナッツ',
  'ファストフード', '外食産業', 'フード', '食品', '食品産業',
  '食品メーカー', '食品業界', '食品飲料',
  'グルメ', 'グルマン', 'スイーツ', 'デザート', 'ケーキ', 'プリン',
  '味', '風味', '食感', 'テクスチャー', 'フレーバー',
  '酸味', '甘味', '塩味', '苦味', 'うま味', 'こく', 'さわやか', 'クリーミー',
  '具材', 'トッピング', 'フィリング', 'ソース',
];

const JAPANESE_WEAK_FOOD_KEYWORDS: readonly string[] = [
  '新商品', '新発売', '新製品', '発売', '発売開始', 'デビュー',
  '商品開発', '製品開発', '新ブランド', 'ブランド',
  'パッケージ', '包装', 'リニューアル', 'リパッケージ',
  '小売', 'コンビニ', 'スーパー', 'ドラッグストア', 'ドラッグストアー',
  'ECサイト', 'ネット通販', '通販', 'オンライン', '店頭', '販売',
  '売上', '売れ筋', '市場', 'シェア', '流通', 'チャネル',
  '受賞', 'キャンペーン', 'コラボ', 'イベント', '発表', 'リリース',
];

const JAPANESE_EXCLUSION_KEYWORDS: readonly string[] = [
  '半導体', 'チップ', '集積回路', 'LSI', 'CPU', 'GPU', 'プロセッサー',
  '電子部品', '電子機器', '家電', 'テクノロジー', 'IT', 'ICT',
  'ソフトウェア', 'ハードウェア', 'AIチップ', '人工知能',
  '銀行', '証券', '保険', '金融', '投資', '資金調達', '上場',
  '株式', '株価', '配当', '決算', '業績予想', 'M&A', '買収',
  'スマホ', 'スマートフォン', 'タブレット', 'パソコン', 'PC',
  'アプリ', 'アプリケーション', 'SNS', 'ソーシャルメディア', 'スマホゲーム',
  '映画', 'ドラマ', 'アニメ', '音楽', 'コンサート', 'ライブ',
  '歌手', 'タレント', '俳優', '女優', '芸能人',
  '不動産', '建設', '住宅', 'マンション',
  '自動車', '車', '電気自動車', 'EV',
  '航空', '飛行機', '鉄道',
  '医薬品', '医療', 'オンライン診療', 'ダイエット薬', 'スリンダ',
  '育毛', '発毛', '育毛ローション', '養毛',
  '美容', '化粧品', 'コスメ', 'スキンケア', 'スキンケアブランド',
  '香水', 'フレグランス', 'フレグランスブランド', '香り',
  '葬儀', '棺', 'お棺', '墓地', '墓', '納骨',
  'アパレル', 'デニム', 'ジーンズ', 'ファッションブランド',
  'デジタルヘルス', 'ヘルスケアテクノロジー',
];

const CHIP_AMBIGUITY_NEGATIVE_HINTS: readonly string[] = [
  'semiconductor', 'gpu', 'cpu', 'processor', 'chipset', 'microchip',
  'silicon', 'wafer', 'circuit', 'electronics', 'hardware',
  'technology', 'ai chip', 'ai accelerator', 'neural chip',
  'wearable device', 'smartwatch', 'wearable tech',
  '3d graphics', 'programming model', 'gl', 'vulkan', 'directx',
  '半導体', 'チップ', '集積回路', 'プロセッサ', '電子部品',
  '芯片', '半导体', '处理器', '显卡', '集成电路', '电子芯片',
  'gpu', '硅片', '晶圆',
];

const CHIP_AMBIGUITY_POSITIVE_HINTS: readonly string[] = [
  'potato chip', 'tortilla chip', 'corn chip', 'pita chip',
  'snack chip', 'crisps', 'kettle chip',
  '薯片', '洋芋片', '薯条', '玉米片', '玉米脆片',
  'ポテトチップス', 'チップス', 'コーンチップ',
];

const STRONG_FOOD_KEYWORDS: readonly string[] = [
  'snack', 'snacks', 'candy', 'chocolate', 'gum', 'bakery',
  'cookie', 'biscuit', 'crisps', 'noodle', 'instant noodle',
  'instant noodles', 'frozen food', 'frozen foods', 'confectionery',
  'gummy', 'gummies', 'jelly', 'puffed snack',
  'beverage', 'beverages', 'drink', 'drinks', 'juice', 'tea', 'coffee',
  'carbonated', 'soda', 'soft drink', 'soft drinks',
  'energy drink', 'energy drinks', 'bottled water',
  'milk tea', 'milktea', 'sparkling water',
  'dairy', 'yogurt', 'yoghurt', 'milk', 'cheese', 'butter',
  'ice cream', 'ice-cream', 'yogurt drink',
  'protein bar', 'protein bars', 'cereal', 'granola', 'oat milk',
  'oatmilk', 'plant based', 'plant-based', 'vegan',
  'meal replacement', 'meal-replacement', 'functional food',
  'functional foods', 'health food', 'health foods',
  'dietary supplement', 'dietary supplements',
  'nutritional supplement', 'nutritional supplements',
  'nutraceutical', 'nutraceuticals',
  'probiotic', 'prebiotic', 'collagen',
  'additive', 'additives',
  'sweetener', 'sweeteners', 'sugar free', 'sugar-free',
  'low sugar', 'low-sugar', 'zero sugar', 'zero-sugar',
  'reduced sugar', 'no added sugar', 'sugar reduction',
  'food industry', 'food and beverage', 'f&b', 'cpg', 'fmcg',
  'packaged food', 'packaged foods', 'grocery',
  'flavor', 'flavors', 'flavour', 'flavours',
  '零食', '糖果', '巧克力', '口香糖', '烘焙', '饼干', '薯片',
  '方便面', '冷冻食品', '速冻食品', '膨化食品', '果冻', '软糖',
  '果脯', '蜜饯', '坚果', '炒货', '肉干', '鱼干', '海苔', '魔芋',
  '辣条', '米饼', '米果', '锅巴',
  '饮料', '饮品', '果汁', '奶茶', '咖啡', '茶饮', '汽水',
  '碳酸饮料', '功能饮料', '能量饮料', '瓶装水', '矿泉水',
  '乳品', '酸奶', '牛奶', '奶酪', '黄油', '冰淇淋', '冰激凌',
  '植物基', '代餐', '代餐棒', '功能食品', '保健食品',
  '营养补充剂', '膳食补充剂', '蛋白棒', '麦片',
  '燕麦奶', '益生菌', '益生元', '胶原蛋白',
  '叶黄素', '阿胶', '补铁', '补钙', '补锌',
  '赤藓糖醇', '三氯蔗糖', '甜菊糖苷',
  '食品行业', '食品饮料', '快消品', '包装食品',
  '新产品', '新品上市', '新品发布',
  ...JAPANESE_STRONG_FOOD_KEYWORDS,
];

const WEAK_FOOD_KEYWORDS: readonly string[] = [
  'ingredient', 'ingredients',
  'sustainable packaging', 'eco friendly packaging',
  'product launch', 'product debut',
  'new product', 'new products',
  'innovation',
  'supermarket',
  'convenience store', 'cvs',
  'ecommerce', 'e-commerce', 'online retail',
  'mass merchandiser', 'distribution',
  'market share', 'sales growth',
  'protein',
  'retail',
  '快消', '零售食品', '产品创新', '新品',
  '配料', '添加剂', '甜味剂', '无糖', '低糖', '零糖',
  '减糖', '代糖',
  '包装', '可持续包装', '环保包装',
  '零售', '便利店', '商超', '电商', '线上零售', '量贩零食',
  '渠道', '销量', '营收',
  '蛋白质', '谷物', '维生素', 'omega-3', '鱼油',
  '软糖', '压片', '胶囊',
  ...JAPANESE_WEAK_FOOD_KEYWORDS,
];

const FOOD_KEYWORDS: readonly string[] = [
  ...STRONG_FOOD_KEYWORDS,
  ...WEAK_FOOD_KEYWORDS,
];

const EXCLUSION_KEYWORDS: readonly string[] = [
  'ai platform', 'saas', 'software as a service', 'cloud computing',
  'blockchain', 'metaverse',
  'funding', 'merger', 'acquisition', 'ipo', 'initial public offering',
  'share buyback', 'stock price', 'stock market',
  'lawsuit', 'litigation', 'regulatory fine', 'class action',
  'investor alert', 'securities', 'equity offering',
  'banking', 'insurance', 'financial services', 'asset management',
  'venture capital', 'private equity', 'hedge fund',
  'series a', 'series b', 'series c', 'series d', 'seed round',
  'pre-a', 'pre-ipo', 'valuation', 'market cap', 'pe ratio',
  'chipmaker', 'chip maker', 'semiconductor', 'chipset', 'gpu',
  'processor', 'microchip', 'silicon', 'circuit', 'electronics',
  'ai chip', 'neural processing', 'quantum computing',
  'wearable device', 'smart watch', 'smartwatch', 'wearable tech',
  'programming model', 'graphics processing',
  'space', 'aerospace', 'satellite', 'nasa', 'spacex',
  'museum', 'exhibition', 'theme park', 'casino', 'gambling',
  'movie', 'film', 'cinema', 'celebrity', 'award show',
  'singer', 'musician', 'concert tour', 'badminton', 'tennis',
  'basketball', 'football', 'soccer',
  'real estate', 'construction', 'automotive', 'car manufacturer',
  'telecom', '5g', 'telecommunications',
  'automotive', 'commercial vehicle', 'electric truck', 'truck maker',
  'farizon', 'geely', 'automaker', 'carmaker', 'vehicle',
  'constellation research', 'supernova awards', 'research award',
  ...JAPANESE_EXCLUSION_KEYWORDS,
];

const CATEGORY_KEYWORD_MAP: Readonly<Record<string, string[]>> = {
  snacks: [
    'snack', 'snacks', 'candy', 'chocolate', 'gum',
    'cookie', 'biscuit', 'crisps', 'confectionery',
    'gummy', 'gummies', 'jelly',
    '零食', '糖果', '巧克力', '口香糖', '烘焙', '饼干',
    '果冻', '软糖', '果脯', '蜜饯', '坚果', '炒货',
    '肉干', '鱼干', '海苔', '魔芋', '辣条',
    '膨化食品', '米饼', '米果', '锅巴',
    'スナック', '菓子', 'チョコレート', 'ガム', 'キャンディ',
    'グミ', 'ゼリー', 'クッキー', 'ビスケット',
    'ポテトチップス', 'チップス', '和菓子', 'せんべい',
  ],
  beverages: [
    'beverage', 'beverages', 'drink', 'drinks', 'juice',
    'coffee', 'carbonated', 'soda', 'soft drink', 'soft drinks',
    'energy drink', 'energy drinks', 'bottled water',
    'milk tea', 'milktea', 'sparkling water',
    '饮料', '饮品', '果汁', '奶茶', '咖啡', '茶饮',
    '汽水', '碳酸饮料', '功能饮料', '能量饮料',
    '瓶装水', '矿泉水',
    '飲料', 'ドリンク', 'ジュース', 'お茶', 'コーヒー',
    '炭酸飲料', 'エナジードリンク', '乳飲料',
    '清涼飲料水', 'サイダー', 'ソーダ', 'スポーツドリンク',
  ],
  dairy: [
    'dairy', 'yogurt', 'yoghurt', 'milk', 'cheese', 'butter',
    'ice cream', 'ice-cream', 'yogurt drink',
    '乳品', '酸奶', '牛奶', '奶酪', '黄油', '冰淇淋', '冰激凌',
    '乳製品', 'ヨーグルト', '牛乳', 'チーズ', 'アイスクリーム',
    'アイス', 'バター',
  ],
  supplements: [
    'protein bar', 'protein bars', 'meal replacement',
    'meal-replacement', 'functional food', 'functional foods',
    'health food', 'health foods', 'dietary supplement',
    'dietary supplements', 'nutritional supplement',
    'nutritional supplements', 'nutraceutical', 'nutraceuticals',
    'protein', 'probiotic', 'prebiotic', 'collagen',
    '植物基', '代餐', '代餐棒', '功能食品', '保健食品',
    '营养补充剂', '膳食补充剂', '蛋白质', '蛋白棒',
    '益生菌', '益生元', '胶原蛋白', '叶黄素', '维生素',
    '阿胶', '补铁', '补钙', '补锌', 'omega-3', '鱼油',
    '软糖', '压片', '胶囊',
    'プロテイン', 'プロテインバー', '植物由来', 'ヴィーガン',
    '機能性食品', 'サプリメント', '栄養補助食品',
    'プロバイオティクス', '乳酸菌', 'コラーゲン',
    '食物繊維', 'ビタミン', 'ミネラル',
  ],
  bakery_cereal: [
    'cereal', 'granola', 'bakery', 'oat milk', 'oatmilk',
    '麦片', '燕麦奶', '谷物', '烘焙', '面包',
    'パン', 'ベーカリー', '食パン', '菓子パン', 'シリアル',
  ],
  frozen_food: [
    'frozen food', 'frozen foods',
    'instant noodle', 'instant noodles',
    '冷冻食品', '速冻食品', '方便面',
    '冷凍食品', '冷凍', 'インスタントラーメン', 'ラーメン',
    'うどん', 'そば', 'パスタ', 'レトルト',
  ],
  ingredients: [
    'ingredient', 'ingredients', 'additive', 'additives',
    'sweetener', 'sweeteners',
    '配料', '添加剂', '甜味剂', '无糖', '低糖', '零糖',
    '减糖', '代糖', '赤藓糖醇', '三氯蔗糖', '甜菊糖苷',
    '原材料', '添加物', '甘味料', '香料', '無糖', '低糖',
    'ゼロシュガー', 'シュガーレス', '代用糖', '調味料',
  ],
  packaging: [
    'packaging', 'sustainable packaging', 'eco friendly packaging',
    '包装', '可持续包装', '环保包装',
    'パッケージ', '包装', 'リニューアル', 'リパッケージ',
  ],
  channel: [
    'retail', 'convenience store', 'cvs', 'ecommerce', 'e-commerce',
    'online retail', 'mass merchandiser', 'distribution',
    'market share', 'sales growth',
    '零售', '便利店', '商超', '电商', '线上零售', '量贩零食',
    '渠道', '销量', '营收',
    '小売', 'コンビニ', 'スーパー', 'ドラッグストア',
    'ECサイト', '通販', '販売', '売上', '市場', 'シェア',
    '流通', 'チャネル',
  ],
};

function normalizeText(text: string): string {
  return text.toLowerCase().trim();
}

function countKeywordMatches(
  text: string,
  keywords: readonly string[],
): { matched: string[]; count: number } {
  const normalized = normalizeText(text);
  const matched: string[] = [];
  for (const kw of keywords) {
    if (normalized.includes(normalizeText(kw))) {
      matched.push(kw);
    }
  }
  return { matched, count: matched.length };
}

function hasChipAmbiguity(text: string): boolean {
  const normalized = normalizeText(text);
  return normalized.includes('chip') && !normalized.includes('potato chip') &&
    !normalized.includes('tortilla chip') && !normalized.includes('corn chip') &&
    !normalized.includes('kettle chip') && !normalized.includes('crisps') &&
    !normalized.includes('chip cookie') && !normalized.includes('chip snack');
}

function hasTechContext(text: string): boolean {
  const normalized = normalizeText(text);
  return CHIP_AMBIGUITY_NEGATIVE_HINTS.some((hint: string) =>
    normalized.includes(hint),
  );
}

function hasFoodContext(text: string): boolean {
  const normalized = normalizeText(text);
  return CHIP_AMBIGUITY_POSITIVE_HINTS.some((hint: string) =>
    normalized.includes(hint),
  );
}

export function isFoodRelated(
  title: string,
  summary: string,
): boolean {
  const combined = `${title} ${summary}`;
  const strongResult = countKeywordMatches(combined, STRONG_FOOD_KEYWORDS);
  const weakResult = countKeywordMatches(combined, WEAK_FOOD_KEYWORDS);
  const foodResult = {
    matched: [...strongResult.matched, ...weakResult.matched],
    count: strongResult.count + weakResult.count,
  };
  const exclusionResult = countKeywordMatches(combined, EXCLUSION_KEYWORDS);

  if (strongResult.count === 0 && weakResult.count === 0) {
    return false;
  }

  if (strongResult.count === 0 && weakResult.count > 0 && exclusionResult.count >= 1) {
    return false;
  }

  if (strongResult.count === 0 && weakResult.count <= 1) {
    return false;
  }

  const ambiguousChip = hasChipAmbiguity(combined);
  if (ambiguousChip && hasTechContext(combined) && !hasFoodContext(combined)) {
    return false;
  }

  if (
    foodResult.count <= 1 &&
    exclusionResult.count >= foodResult.count * 3 &&
    exclusionResult.count >= 2
  ) {
    return false;
  }

  if (exclusionResult.count >= 5 && foodResult.count <= 2) {
    return false;
  }

  return true;
}

export interface FoodClassificationResult {
  isRelevant: boolean;
  categories: string[];
  confidence: number;
}

export function classifyFoodCategory(
  title: string,
  summary: string,
): FoodClassificationResult {
  const combined = `${title} ${summary}`;
  const strongResult = countKeywordMatches(combined, STRONG_FOOD_KEYWORDS);
  const weakResult = countKeywordMatches(combined, WEAK_FOOD_KEYWORDS);
  const foodResult = {
    matched: [...strongResult.matched, ...weakResult.matched],
    count: strongResult.count + weakResult.count,
  };
  const exclusionResult = countKeywordMatches(combined, EXCLUSION_KEYWORDS);

  const categories: string[] = [];

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORD_MAP)) {
    const catResult = countKeywordMatches(combined, keywords);
    if (catResult.count > 0) {
      categories.push(category);
    }
  }

  let confidence = 0;
  if (foodResult.count > 0) {
    confidence = Math.min(strongResult.count * 0.2 + weakResult.count * 0.08, 0.6);
    confidence += Math.min(categories.length * 0.1, 0.3);
    const titleStrongResult = countKeywordMatches(title, STRONG_FOOD_KEYWORDS);
    if (titleStrongResult.count > 0) {
      confidence += 0.1;
    }
    if (exclusionResult.count > 0) {
      confidence -= Math.min(exclusionResult.count * 0.08, 0.3);
    }
  }

  confidence = Math.max(0, Math.min(1, confidence));

  let isRelevant = strongResult.count > 0 || (weakResult.count > 1 && exclusionResult.count === 0);

  const ambiguousChip = hasChipAmbiguity(combined);
  if (ambiguousChip && hasTechContext(combined) && !hasFoodContext(combined)) {
    isRelevant = false;
  }

  if (
    foodResult.count <= 1 &&
    exclusionResult.count >= foodResult.count * 3 &&
    exclusionResult.count >= 2
  ) {
    isRelevant = false;
  }

  if (exclusionResult.count >= 5 && foodResult.count <= 2) {
    isRelevant = false;
  }

  if (strongResult.count === 0 && weakResult.count > 0 && exclusionResult.count >= 1) {
    isRelevant = false;
  }

  return {
    isRelevant,
    categories,
    confidence: Math.round(confidence * 100) / 100,
  };
}
