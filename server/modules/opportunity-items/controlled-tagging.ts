import { TAG_DICTIONARY, LEGACY_TAG_GROUPS, TAG_SPEC_VERSION, type ControlledTagging, type TagGroup, type TagEvidence } from '@shared/opportunity-tagging';

type Input = { title: string; coreFacts: string; sourceName?: string; sourceUrl?: string; originalTitle?: string | null; originalCoreFacts?: string | null; sourceRegion?: string };
type Rules = Partial<Record<TagGroup, Record<string, RegExp>>>;
// “酱香”“酱卤”等词描述其他食品时，单字“酱”不足以确认品类。
export const sauceCategoryPattern = /(?<![\p{L}])酱(?![\p{L}])|(?:番茄|蕃茄|辣椒|香辣|豆瓣|黄豆|甜面|海鲜|牛肉|香菇|蒜蓉|咖喱|烧烤|意面|沙拉|蛋黄|芥末|花生|芝麻|坚果|巧克力|果|蘸|拌饭|拌面|调味|抹)酱(?!味|风味|風味)|酱(?:料|汁|类)|\b(?:sauces?|ketchups?|catsup|mayonnaise|pesto|gochujang|sriracha|tahini|chutneys?|marmalades?|(?:fruit|berry|strawberry) jams?|(?:peanut|almond|cashew|nut) butters?|(?:chocolate|hazelnut|sandwich) spreads?|(?:cheese|bean|yogurt|salsa) dips?)\b(?![- ](?:flavo[u]?red|flavo[u]?r)\b)|(?<!Cinco de )\bmayo\b(?![- ](?:clinic|foundation|hospital|county|flavo[u]?red|flavo[u]?r)\b)/iu;
// Patterns map source wording to the fixed dictionary. They never create a tag.
const rules: Rules = {
  '资料类型': {
    '新品上市': /新品(?:上市|发布)|推出.{0,12}新品|\b(?:launch(?:es|ed|ing)?|debut(?:s|ed)?)\b/iu,
    '原料创新': /原料创新|新型原料|\b(?:novel|new|innovative) ingredients?\b/iu,
    '配方工艺': /配方|加工工艺|泡沫垫干燥|\b(?:formulation|processing technolog(?:y|ies)|manufacturing process|foam[\s‐‑–—-]*mat drying)\b/iu,
    '行业趋势': /行业趋势|市场趋势|消费趋势|发展趋势|市场前景|行业动态|趋势分析|\b(?:industry|market|consumer|macro|longevity) trends?\b/iu,
    '消费者研究': /消费者(?:研究|调研|调查)|\bconsumer (?:research|survey|study)\b/iu,
    '成品测试': /成品(?:测试|检测|试验)|\b(?:finished.product|product) (?:testing|test results|trial)\b/iu,
    '法规动态': /法规|监管规定|\b(?:legislation|regulations?|regulatory (?:review|news|requirements?|agenc(?:y|ies)|authorit(?:y|ies)|compliance|approvals?|standards?|frameworks?|polic(?:y|ies)|updates?|changes?)|FDA approval)\b/iu,
  },
  '创新类型': {
    '全新产品': /全新产品|新产品|新品|首款|\b(?:new|brand.new) (?:product|snack|candy|confection|chocolate bar|beverage)s?\b/iu,
    '新口味': /新口味|新风味|推出.{0,15}(?:口味|风味)|\b(?:new flavo[u]?rs?|flavo[u]?r innovation)\b/iu,
    '配方升级': /配方升级|改良配方|优化配方|配方改良|\b(?:reformulat\w*|improved recipe|updated formulation)\b/iu,
    '新形态': /新形态|\bnew (?:format|form|shape)s?\b/iu,
    '新规格': /新规格|\bnew (?:size|portion size)s?\b/iu,
    '新包装': /新包装|\bnew (?:packaging|package design)\b|(?:sustainable|innovative|novel)[\s-]+functional[\s-]+food[\s-]+packaging/iu,
    '新市场上市': /首次进入.{0,15}市场|新市场上市|\b(?:enters? a new market|first launch in)\b/iu,
    '季节限定': /季节限定|节日限定|\bseasonal (?:edition|flavo[u]?r|product|offering|menu|release|range)|(?:holiday|Christmas|Halloween).{0,35}(?:limited|LTO)|(?:limited|LTO).{0,35}(?:holiday|Christmas|Halloween)\b/iu,
  },
  '产品阶段': {
    '供应商应用样品': /供应商应用样品|应用样品|\b(?:application sample|supplier prototype)s?\b/iu,
    '概念展示': /概念展示|概念样品|\bconcept (?:demonstration|showcase|product)\b/iu,
    '已宣布': /已宣布|宣布推出|\bannounc(?:es|ed|ing)\b/iu,
    '计划上市': /计划上市|即将上市|拟上市|\b(?:will launch|plans? to launch|scheduled to launch|launching soon)\b/iu,
    '已发售': /已发售|现已上市|已经上市|正式开售|现已上架|\b(?:now available|available (?:at|online|in stores)|on shelves|has hit stores)\b/iu,
  },
  '食品品类': {
    '酱': sauceCategoryPattern,
    '饼干': /饼干|ビスケット|クッキー|\b(?:cookies?|biscuits?|crackers?)\b/iu,
    '膨化零食': /膨化零食|膨化食品|\b(?:puffed|extruded) snacks?\b/iu,
    '糖果': /糖果|软糖|硬糖|口香糖|キャンディ|グミ|\b(?:cand(?:y|ies)|confection(?:s|ery)?|mints?|gumm(?:y|ies)|chewing gum)\b/iu,
    '巧克力': /巧克力(?!味|风味|饼干|蛋糕|涂层)|チョコレート(?!味)|\bchocolates?\b(?![ -]*(?:flavo[u]?r|cookies?|cakes?|coated))/iu,
    '坚果籽类': /坚果零食|混合坚果|坚果籽类|籽类零食|\b(?:nut snacks?|mixed nuts|roasted (?:nuts|almonds|pistachios|cashews))\b/iu,
    '水果零食': /水果零食|果干|水果干|\b(?:fruit snacks?|dried fruit)\b/iu,
    '肉类零食': /肉类零食|肉干|肉脯|\b(?:jerky|meat snacks?)\b/iu,
    '豆制零食': /豆制零食|豆干|素肉|\b(?:soy snacks?|tofu snacks?)\b/iu,
    '魔芋零食': /魔芋(?:爽|零食|制品)|\bkonjac snacks?\b/iu,
    '海苔': /海苔|\b(?:nori|seaweed snacks?)\b/iu,
    '谷物棒': /谷物棒|\b(?:cereal|granola) bars?\b/iu,
    '乳类零食': /乳类零食|奶酪棒|\b(?:dairy snacks?|cheese snacks?|cheese sticks?)\b/iu,
    '果冻': /果冻|ゼリー|\bjell(?:y|ies)\b/iu,
    '烘焙零食': /烘焙零食|面包|蛋糕|菓子パン|\b(?:bread|cakes?|bakery|pastr(?:y|ies)|muffins?)\b/iu,
  },
  '产品形态': {
    '脆片': /脆片|\b(?:chips|crisps)\b/iu, '脆球': /脆球|\bcrispy balls?\b/iu,
    '条状': /条状|棒状|\b(?:chocolate|cereal|granola|protein|energy|snack) bars?\b/iu, '颗粒': /颗粒状|\bgranules?\b/iu,
    '夹心': /夹心|\b(?:filled|filling|sandwich cookies?)\b/iu, '涂层': /涂层|裹层|\b(?:coated|coating)\b/iu,
    '软糖': /软糖|グミ|\bgumm(?:y|ies)\b/iu, '咀嚼片': /咀嚼片|\bchewable tablets?\b/iu,
    '凝胶': /凝胶|\bgels?\b/iu, '挤压泥': /挤压泥|吸吸泥|\bsqueezable pur[eé]e\b/iu,
    '冻干块': /冻干块|\bfreeze.dried (?:chunks?|cubes?|pieces?)\b/iu,
    '混合组合': /混合组合|组合装|\b(?:assortment|mixed pack|variety pack)\b/iu,
  },
  '产品基底': {
    '谷物': /以谷物为基底|谷物基底|\b(?:grain|cereal|wheat|oat|rice).based\b/iu,
    '薯类': /薯类基底|以(?:马铃薯|土豆|红薯)为|\b(?:potato|sweet potato).based\b/iu,
    '豆类': /豆类基底|以豆类为|\b(?:soy|bean|pea).based\b/iu,
    '魔芋': /魔芋基底|以魔芋为|\bkonjac.based\b/iu, '水果': /水果基底|以水果为|\bfruit.based\b/iu,
    '蔬菜': /蔬菜基底|以蔬菜为|\bvegetable.based\b/iu,
    '肉类': /肉类基底|以肉类为|\bmeat.based\b/iu,
    '水产': /水产基底|以(?:鱼|虾)为基底|\b(?:fish|seafood).based\b/iu,
    '乳制品': /乳制品基底|以牛奶为|\bdairy.based\b/iu,
    '坚果籽类': /坚果基底|以坚果为|\b(?:nut|seed).based\b/iu,
    '复合基底': /复合基底|\bcomposite base\b/iu,
  },
  '营养与功能原料': {
    '蛋白': /蛋白|\b(?:proteins?|albumin|egg whites?)\b/iu, '膳食纤维': /膳食纤维|食物纤维|高纤维|富含纤维|\b(?:dietary fib(?:er|re)|fib(?:er|re).rich|high.fib(?:er|re))\b/iu,
    '抗性淀粉': /抗性淀粉|\bresistant starch\b/iu, '益生元': /益生元|\bprebiotics?\b/iu,
    '益生菌': /益生菌|\bprobiotics?\b/iu, '后生元': /后生元|\bpostbiotics?\b/iu,
    '维生素': /维生素|ビタミン|\bvitamins?\b/iu, '矿物质': /矿物质|\bminerals?\b/iu,
    '植物提取物': /植物提取物|\b(?:plant|botanical) extracts?\b/iu,
    '功能油脂': /功能油脂|\b(?:functional oils?|omega.3|MCT oil)\b/iu,
  },
  '甜味体系': {
    '蔗糖': /(?<!三氯)蔗糖|(?:甘蔗|白砂|绵白|白)糖|\b(?:sucrose|cane sugar|table sugar|sugar cane|sugarcane)\b/iu, '其他糖类': /葡萄糖|果糖|乳糖|\b(?:glucose|fructose|lactose|maltose)\b/iu,
    '糖醇': /糖醇|赤藓糖醇|麦芽糖醇|木糖醇|山梨糖醇|\b(?:sugar alcohols?|polyols?|erythritol|maltitol|xylitol|sorbitol)\b/iu,
    '高倍甜味剂': /高倍甜味剂|甜菊糖苷|三氯蔗糖|\b(?:stevia|steviol|sucralose|aspartame|acesulfame)\b/iu,
    '其他甜味原料': /阿洛酮糖|罗汉果甜苷|\b(?:allulose|monk fruit)\b/iu,
    '复配体系': /复配甜味|\bsweetener (?:blend|system)\b/iu,
  },
  '添加剂角色': {
    '甜味': /甜味剂|\bsweeteners?\b/iu, '乳化': /乳化剂|\bemulsifiers?\b/iu,
    '增稠或凝胶': /增稠剂|凝胶剂|\b(?:thickeners?|thickening agents?|gelling agents?)\b/iu,
    '膨松': /膨松剂|\bleavening agents?\b/iu, '抗氧化': /抗氧化剂|\bantioxidants?\b/iu,
    '防腐': /防腐剂|\bpreservatives?\b/iu, '着色': /着色剂|色素|\b(?:colou?rants?|food colou?r)\b/iu,
    '风味': /食用香精|调味剂|\bflavo[u]?ring agents?\b/iu,
  },
  '加工工艺': {
    '烘焙': /烘焙|烘烤|\bbak(?:ing|ed)\b/iu, '挤压膨化': /挤压膨化|\bextrusion\b/iu,
    '油炸': /油炸|\b(?:fried|frying|deep.fried)\b/iu, '非油炸干燥': /非油炸干燥|泡沫垫干燥|\b(?:non.fried drying|foam[\s‐‑–—-]*mat drying)\b/iu,
    '冻干': /冻干|\bfreeze.dr(?:ied|ying)\b/iu, '发酵': /发酵|\bferment(?:ed|ation|ing)\b/iu,
    '充气': /充气工艺|\baerat(?:ion|ed)\b/iu, '包埋': /包埋|\bencapsulat(?:ion|ed)\b/iu,
    '涂层': /涂层工艺|裹衣工艺|\bcoating process\b/iu, '复合工艺': /复合工艺|\bcombined process\b/iu,
  },
  '风味': {
    '麻辣': /麻辣|\bmala\b/iu, '甜辣': /甜辣|\bsweet (?:and |& )?spicy\b/iu,
    '酸辣': /酸辣|\bhot and sour\b/iu, '酸甜': /酸甜|\bsweet and sour\b/iu,
    '咸鲜': /咸鲜|\bumami\b/iu, '奶香': /奶香|奶味|\b(?:milky|milk.flavo[u]?red|cream.flavo[u]?red)\b/iu,
    '果味': /果味|水果味|\b(?:fruit|strawberry|grape|cranberry|cherry|mango|lemon).flavo[u]?r(?:ed)?\b/iu,
    '坚果香': /坚果香|坚果味|\bnutty flavo[u]?r\b/iu,
    '可可': /可可味|巧克力味|\b(?:cocoa|chocolate).flavo[u]?r(?:ed)?\b/iu,
    '烘烤香': /烘烤香|\btoasted flavo[u]?r\b/iu, '地方风味': /地方风味|地域风味|\bregional flavo[u]?rs?\b/iu,
    '复合风味': /复合风味|\bcomplex flavo[u]?r\b/iu,
  },
  '口感': {
    '酥脆': /酥脆|\bcrispy\b/iu, '硬脆': /硬脆|\bbrittle\b/iu, '松脆': /松脆|\bcrunchy\b/iu,
    '韧或耐嚼': /耐嚼|韧劲|\bchewy\b/iu, '软糯': /软糯|\bsoft and sticky\b/iu,
    '绵密': /绵密|\bdense texture\b/iu, '顺滑': /顺滑|\bsmooth texture\b/iu,
    '爆浆': /爆浆|\bbursting filling\b/iu, '颗粒感': /颗粒感|\bgrainy texture\b/iu,
  },
  '营养宣称': {
    '高蛋白': /高蛋白|富含蛋白|\b(?:high.protein|protein.rich|rich in protein)\b/iu, '高纤维': /高纤维|高膳食纤维|富含(?:膳食)?纤维|\b(?:high.fib(?:er|re)|fib(?:er|re).rich|rich in fib(?:er|re))\b/iu,
    '低糖': /低糖|\blow.sugar\b/iu, '无糖': /无糖|ゼロシュガー|\b(?:sugar.free|zero sugar)\b/iu,
    '低脂': /低脂|\blow.fat\b/iu, '低能量': /低能量|低卡路里|低热量|低卡食品|\blow.(?:calorie|energy)\b/iu,
    '营养强化': /营养强化|\bfortified\b/iu,
  },
  '健康主题': {
    '营养补充': /营养补充|补充营养|营养摄入|营养需求|营养支持|\bnutrition(?:al)? (?:support|intake|needs?)\b|\bnutritional supplementation\b/iu,
    '肠道或消化': /肠道|肠胃|消化健康|消化系统|胃肠道|\b(?:gut|digestive|intestinal|microbiome)\b|\b(?:gut health|digestive health|digestion)\b/iu,
    '饱腹或体重管理': /饱腹|体重管理|控制体重|肥胖管理|食欲控制|减重管理|\b(?:weight loss|weight control|appetite control|feeling full)\b|\b(?:satiety|weight management)\b/iu,
    '骨骼': /骨骼健康|\bbone health\b/iu, '皮肤或美容': /皮肤健康|美容|\b(?:skin health|beauty)\b/iu,
    '情绪或睡眠': /情绪|睡眠|\b(?:mood|sleep)\b/iu,
  },
  '原文人群': {
    '明确年龄段': /\d{1,2}\s*(?:至|到|[-–])\s*\d{1,2}\s*岁|aged?\s+\d{1,2}(?:\s*[-–]\s*\d{1,2})?/iu,
    '女性': /女性|妇女|\b(?:women|female)\b/iu, '男性': /男性|\b(?:men|male)\b/iu,
    '一般成年人': /一般成年人|普通成年人|\bgeneral adults?\b/iu,
    '儿童': /儿童|孩子|\b(?:children|kids)\b/iu, '老年人': /老年人|银发|\b(?:elderly|older adults)\b/iu,
    '专业运动人群': /专业运动员|专业运动人群|\bprofessional athletes?\b/iu,
    '特定人群': /特定人群|吞咽困难(?:者|患者|人群)?|\b(?:specific population|dysphagia|people with swallowing difficulties)\b/iu,
  },
  '原文场景': {
    '办公室': /办公室|\boffice\b/iu, '通勤': /通勤|\bcommut(?:e|ing)\b/iu,
    '早餐': /早餐|\bbreakfast\b/iu, '下午加餐': /下午加餐|下午茶|\bafternoon snack\b/iu,
    '居家休闲': /居家休闲|\bleisure at home\b/iu, '旅行或户外': /户外|旅途中|\b(?:outdoor|travelling|traveling)\b/iu,
    '运动相关': /运动场景|锻炼|健身|\b(?:workouts?|exercise|physical activity)\b/iu,
    '睡前': /睡前|\bbedtime|before sleep\b/iu,
  },
  '消费任务': {
    '解馋': /解馋|\bsatisfy cravings\b/iu, '补充营养': /补充营养|\bsupplement nutrition\b/iu,
    '缓解饥饿': /缓解饥饿|\b(?:relieve hunger|satisfy hunger)\b/iu,
    '便携食用': /便携食用|方便携带|便于携带|随身携带|即食|\b(?:on.the.go|portable|ready.to.eat)\b/iu, '分享': /供分享|适合分享|分享装|\bfor sharing\b/iu,
    '控制份量': /控制份量|份量控制|\bportion control\b/iu,
  },
};


// 常见表达与标准标签的对应关系；保留词组边界，避免任意相似字符造成误标。
const synonyms: Rules = {
  '资料类型': { '新品上市': /上市新品|新品上架|推出新款|new product launch/iu, '原料创新': /创新原料|新原料|ingredient innovation/iu, '配方工艺': /配方研发|生产工艺|产品配方|recipe formulation/iu, '行业趋势': /消费动向|市场动向|市场洞察|行业洞察|flavo[u]?r trends?|market insights?/iu, '消费者研究': /消费者洞察|消费者问卷|消费调研|consumer insights?/iu, '法规动态': /监管政策|食品标准|食品法规|监管新规/iu },
  '创新类型': { '全新产品': /推出新款|全新推出|newly launched product/iu, '新口味': /新增口味|口味上新|推出新风味|new taste/iu, '配方升级': /配方更新|改良配料|recipe improvement/iu, '新形态': /全新形态|创新形态|new product format/iu, '新规格': /全新规格|推出.{0,8}规格|new pack size/iu, '新包装': /包装升级|包装焕新|包装改版|redesigned packaging/iu, '季节限定': /节庆限定|圣诞限定|春节限定|holiday edition|(?:年末|新春|新年|お正月|正月|冬季|秋冬|夏季|春季).{0,20}(?:福袋|限定|フェア)|福袋.{0,15}(?:20\d{2}|新春|新年|限定)|福袋20\d{2}|季節限定|(?:冬|夏|春|秋)限定/iu },
  '产品阶段': { '概念展示': /概念产品|概念验证样品|product concept/iu, '已宣布': /(?:福袋|限定商品|新商品).{0,30}(?:発売|発表|予約)|(?:発売|発表).{0,20}(?:福袋|限定商品|新商品)/iu, '计划上市': /预计上市|准备上市|将于.{0,12}上市|launch planned|事前予約を開始する|予約受付を開始する|予約を開始する/iu, '已发售': /已开售|正在销售|已经开售|已上架|已在售|on sale now/iu },
  '食品品类': { '饼干': /曲奇|苏打饼|威化饼|饼干棒|短饼|wafer biscuits?/iu, '膨化零食': /膨化薯片|膨化脆|膨化小食|puffed snacks?/iu, '糖果': /糖块|棒棒糖|太妃糖|棉花糖|牛轧糖|lollipops?|toffees?|marshmallows?/iu, '坚果籽类': /烤坚果|烘烤坚果|烘焙坚果|调味坚果|nut mix/iu, '水果零食': /果脯|蜜饯|冻干水果|fruit crisps?/iu, '肉类零食': /牛肉干|鸡肉干|猪肉脯|肉条零食|meat jerky/iu, '豆制零食': /豆腐干|豆皮零食|豆制品零食|bean snacks?/iu, '海苔': /海苔零食|紫菜零食|seaweed crisps?/iu, '谷物棒': /麦片棒|燕麦棒|谷物能量棒|oat bars?/iu, '乳类零食': /奶酪零食|奶酪块|奶酪脆|奶片|乳酪零食|cheese cubes?/iu, '烘焙零食': /糕点|曲奇面包|玛芬|可颂|croissants?/iu },
  '产品形态': { '脆片': /薄脆片|薯片|谷物脆片|crispy slices?/iu, '脆球': /膨化球|脆丸|crunchy balls?/iu, '条状': /零食棒|蛋白棒|能量棒|谷物棒|棒形|长条形/iu, '颗粒': /小颗粒|颗粒状|颗粒型|granulated/iu, '夹心': /夹馅|内馅|注心|stuffed|centre.fill/iu, '涂层': /包裹涂层|外层包裹|enrobed/iu, '咀嚼片': /咀嚼锭|咀嚼片剂|chewable tabs?/iu, '冻干块': /冻干小块|冻干颗粒块|freeze.dried cubes?/iu, '混合组合': /混合装|多口味组合|什锦装|assorted pack/iu },
  '产品基底': { '谷物': /以(?:燕麦|大米|小麦|玉米)为(?:主要原料|原料|基底)|(?:燕麦|大米|小麦|玉米)基底/iu, '薯类': /(?:马铃薯|土豆|红薯)基底|以(?:马铃薯|土豆|红薯)为主要原料/iu, '豆类': /以(?:大豆|黄豆|豌豆)为(?:主要原料|原料|基底)|(?:大豆|黄豆|豌豆)基底/iu, '水果': /以水果为(?:主要原料|原料|基底)|水果制成的基底/iu, '乳制品': /以(?:牛奶|奶酪|乳制品)为(?:主要原料|原料|基底)|乳基底|milk.based/iu, '坚果籽类': /以(?:坚果|杏仁|花生)为(?:主要原料|原料|基底)/iu },
  '营养与功能原料': { '蛋白': /乳清蛋白|大豆蛋白|豌豆蛋白|protein isolate/iu, '膳食纤维': /膳食纤维素|菊粉|可溶性纤维|不可溶性纤维|inulin|soluble fib(?:er|re)/iu, '抗性淀粉': /抗消化淀粉|resistant starch/iu, '益生元': /低聚果糖|低聚半乳糖|fructooligosaccharides?|galactooligosaccharides?/iu, '益生菌': /乳酸菌|双歧杆菌|lactobacill(?:us|i)|bifidobacteri(?:um|a)/iu, '后生元': /灭活益生菌|post.biotics?/iu, '维生素': /维他命|vitamin [a-z]/iu, '矿物质': /矿物元素|矿物营养素/iu, '植物提取物': /植物萃取物|草本提取物|botanical extract/iu, '功能油脂': /鱼油|中链甘油三酯|omega[- ]?3|fish oil/iu },
  '甜味体系': { '其他糖类': /麦芽糖|玉米糖浆|葡萄糖浆|fructose syrup|glucose syrup/iu, '高倍甜味剂': /安赛蜜|阿斯巴甜|甜菊糖|甜叶菊|糖精钠|acesulfame potassium/iu, '其他甜味原料': /阿洛酮糖|罗汉果提取物|monk.fruit extract/iu, '复配体系': /复配甜味剂|复合甜味剂|blended sweeteners?/iu },
  '添加剂角色': { '乳化': /乳化稳定剂|emulsifying agents?/iu, '增稠或凝胶': /增稠稳定剂|胶凝剂|gel.forming agents?/iu, '膨松': /发酵粉|膨胀剂|raising agents?/iu, '抗氧化': /抗氧化防腐剂|antioxidant agents?/iu, '防腐': /防腐保鲜剂|保藏剂|preservative agents?/iu, '着色': /食用色素|食用色料|food dyes?/iu, '风味': /食品香精|香味剂|flavouring substances?/iu },
  '加工工艺': { '烘焙': /烤制|烘制|oven.baked/iu, '挤压膨化': /挤压成型膨化|挤出膨化|extruded and puffed/iu, '油炸': /炸制|油炸制成|deep fry/iu, '非油炸干燥': /热风干燥|烘干脱水|air.dried/iu, '冻干': /冷冻干燥|lyophili[sz]ed/iu, '发酵': /乳酸发酵|fermentation/iu, '包埋': /微胶囊化|microencapsulat/iu, '涂层': /外层裹衣|表面包衣/iu },
  '风味': { '麻辣': /麻辣味|花椒辣味/iu, '甜辣': /甜中带辣|蜜辣|sweet.spicy/iu, '酸辣': /酸味带辣|sour.spicy/iu, '酸甜': /甜酸|酸酸甜甜|sweet.tart/iu, '咸鲜': /鲜咸|鲜味|savou?ry umami/iu, '奶香': /乳香|浓郁奶香|奶油味|creamy flavo[u]?r/iu, '果味': /草莓味|芒果味|葡萄味|柠檬味|莓果味|柑橘味|fruity flavo[u]?r/iu, '坚果香': /花生香|杏仁香|榛子香|nutty taste/iu, '可可': /巧克力风味|可可风味|chocolate taste/iu, '烘烤香': /烘焙香|烤香|roasted aroma/iu },
  '口感': { '酥脆': /香酥|酥香脆|酥脆口感|crisp texture/iu, '松脆': /嘎嘣脆|爽脆|脆爽|crunchy texture/iu, '韧或耐嚼': /有嚼劲|富有嚼劲|劲道|chewiness/iu, '软糯': /软软糯糯|软弹糯|soft chewy texture/iu, '绵密': /细腻绵密|绵软细腻/iu, '顺滑': /丝滑|柔滑|smooth and creamy/iu, '爆浆': /流心|流馅|molten cent(?:er|re)/iu },
  '营养宣称': { '高蛋白': /高蛋白质|蛋白质丰富|高含量蛋白质|packed with protein/iu, '高纤维': /富含膳食纤维|高纤|rich in dietary fib(?:er|re)/iu, '低糖': /低含糖|low in sugar/iu, '无糖': /不含糖|零糖|sugar free|no sugar/iu, '低脂': /低脂肪|low in fat/iu, '低能量': /低卡路里|热量低|low in calories/iu, '营养强化': /强化维生素|强化矿物质|vitamin.fortified/iu },
  '健康主题': { '营养补充': /补充营养素|营养摄取|营养均衡|nutritional needs?/iu, '肠道或消化': /消化道|肠胃健康|肠道健康|digestive wellness/iu, '饱腹或体重管理': /增加饱腹感|延长饱腹|体重控制|weight.loss|feeling fuller/iu, '骨骼': /骨健康|骨密度|bone strength/iu, '皮肤或美容': /护肤|皮肤保养|skin wellness/iu, '情绪或睡眠': /助眠|睡眠质量|情绪健康|sleep quality/iu },
  '原文人群': { '女性': /女士|妇女|women.s health/iu, '男性': /男士|men.s health/iu, '儿童': /小朋友|幼儿|青少年儿童|childrens?/iu, '老年人': /(?<!\d\s?年\s?)老人|长者|中老年|senior citizens?|seniors\b/iu, '专业运动人群': /职业运动员|elite athletes?/iu },
  '原文场景': { '办公室': /办公场景|工作间隙|at work/iu, '通勤': /上下班途中|上班途中|daily commute/iu, '早餐': /早饭|早膳|morning meal/iu, '下午加餐': /午后加餐|午后茶点|afternoon tea/iu, '居家休闲': /居家看剧|在家休闲|relaxing at home/iu, '旅行或户外': /旅行途中|露营|徒步|on a trip|camping/iu, '运动相关': /运动后|运动前|健身后|post.workout/iu, '睡前': /入睡前|临睡前|before bed/iu },
  '消费任务': { '解馋': /满足口腹之欲|满足嘴馋|解嘴馋|curb cravings/iu, '补充营养': /营养补给|补充蛋白质|nutrient intake/iu, '缓解饥饿': /充饥|垫肚子|缓解饿感|beat hunger/iu, '便携食用': /便于携带|方便携带|随拿随吃|独立便携|grab.and.go/iu, '分享': /适合与.{0,8}分享|家庭分享|shareable/iu, '控制份量': /控制食用份量|定量食用|portion.controlled/iu },
};
for (const [group, mapping] of Object.entries(synonyms) as [TagGroup, Record<string, RegExp>][]) {
  const target = rules[group] ??= {};
  for (const [value, alias] of Object.entries(mapping)) {
    const original = target[value];
    target[value] = original ? new RegExp(`(?:${original.source})|(?:${alias.source})`, 'iu') : alias;
  }
}

const places: [string, string, RegExp][] = [
  ['中国', '中国', /中国|\bChina\b/iu], ['日韩', '日本', /日本|\bJapan\b/iu], ['日韩', '韩国', /韩国|\bSouth Korea\b/iu],
  ['东南亚', '新加坡', /新加坡|\bSingapore\b/iu], ['东南亚', '泰国', /泰国|\bThailand\b/iu],
  ['东南亚', '马来西亚', /马来西亚|\bMalaysia\b/iu], ['东南亚', '印度尼西亚', /印度尼西亚|印尼|\bIndonesia\b/iu],
  ['南亚及其他亚太', '印度', /印度(?!尼西亚)|\bIndia\b/iu],
  ['北美', '美国', /美国|\b(?:United States|USA)\b|\bU\.S\./iu], ['北美', '加拿大', /加拿大|\bCanada\b/iu],
  ['欧洲', '英国', /英国|\b(?:United Kingdom|UK|Britain)\b/iu], ['欧洲', '法国', /法国|\bFrance\b/iu],
  ['欧洲', '德国', /德国|\bGermany\b/iu], ['澳新', '澳大利亚', /澳大利亚|\bAustralia\b/iu],
  ['澳新', '新西兰', /新西兰|\bNew Zealand\b/iu],
  ['东南亚', '越南', /越南|\bVietnam\b/iu], ['东南亚', '菲律宾', /菲律宾|\bPhilippines\b/iu],
  ['拉美', '墨西哥', /墨西哥|\bMexico\b/iu], ['拉美', '巴西', /巴西|\bBrazil\b/iu],
  ['中东', '阿联酋', /阿联酋|\b(?:UAE|United Arab Emirates)\b/iu], ['非洲', '南非', /南非|\bSouth Africa\b/iu],
  ['欧洲', '', /欧洲|\bEurope\b/iu], ['北美', '', /北美|\bNorth America\b/iu],
  ['东南亚', '', /东南亚|\bSoutheast Asia\b/iu], ['中东', '', /中东|\bMiddle East\b/iu],
  ['非洲', '', /非洲|\bAfrica\b/iu], ['拉美', '', /拉美|\bLatin America\b/iu],
];

export function deriveControlledTags(input: Input): ControlledTagging {
  const result: ControlledTagging = { version: TAG_SPEC_VERSION, primaryMaterialType: null, groups: {}, evidence: [], markets: [], notes: [] };
  const fields: { field: TagEvidence['field']; text: string }[] = [
    { field: input.originalTitle ? 'originalTitle' : 'title', text: input.originalTitle || input.title || '' },
    { field: input.originalCoreFacts ? 'originalCoreFacts' : 'coreFacts', text: input.originalCoreFacts || input.coreFacts || '' },
    ...(input.originalTitle && input.title && input.title !== input.originalTitle ? [{ field: 'title' as const, text: input.title }] : []),
    ...(input.originalCoreFacts && input.coreFacts && input.coreFacts !== input.originalCoreFacts ? [{ field: 'coreFacts' as const, text: input.coreFacts }] : []),
  ];
  // Social organizers add summaries before this marker. Only use the quoted body.
  const body = fields[1];
  const retailVenue = /\b(?:opens?|opening|unveils?)\b.{0,100}\b(?:snack bar|store|retail location|caf[eé])\b/iu.test(fields[0].text);
  const prototype = fields.some(f => /供应商应用样品|应用样品|概念展示|概念样品|\b(?:application sample|supplier prototype|concept showcase|concept demonstration|concept product|concept sample)\b/iu.test(f.text));
  const names = [...body.text.matchAll(/(?:^|\n)\s*(?:产品|商品|品名)[：:]\s*([^\n]+)/g)].map(match => match[1].trim());
  const multiple = new Set(names).size > 1 || /合集|盘点/.test(fields[0].text) ||
    fields.some(f => /产品[AB甲乙]|另一(?:款|品牌)|分别含|\b(?:product [AB]|brand [AB]|another product|respectively)\b/iu.test(f.text));
  if (multiple) result.notes.push('存在多个对象，未将产品属性合并到同一卡片；请按产品或研究对象拆分后确认。');
  const add = (group: TagGroup, value: string, field: TagEvidence['field'], text: string, start: number, end: number) => {
    if (!(TAG_DICTIONARY[group] as readonly string[]).includes(value)) throw new Error('标签不在规范字典中');
    const values = result.groups[group] ??= [];
    if (values.includes(value)) return result.evidence.findIndex(e => e.group === group && e.value === value);
    values.push(value);
    result.evidence.push({ group, value, field, quote: text.slice(start, end), start, end, sourceUrl: input.sourceUrl || '',
      origin: 'automatic', status: '待人工确认', subject: group === '资料类型' ? '资料' : input.title });
    return result.evidence.length - 1;
  };
  for (const { field, text } of fields) {
    const bodyOffset = field.endsWith('CoreFacts') || field === 'coreFacts'
      ? (text.includes('【原文正文】') ? text.indexOf('【原文正文】') + '【原文正文】'.length : 0) : 0;
    const clauses = [...text.slice(bodyOffset).matchAll(/[^。！？!?;\n]+/gu)];
    for (const clause of clauses) {
      const value = clause[0], offset = bodyOffset + clause.index!;
      for (const [group, mapping] of Object.entries(rules) as [TagGroup, Record<string, RegExp>][]) {
        if (multiple && group !== '资料类型') continue;
        for (const [tag, pattern] of Object.entries(mapping)) {
          if (prototype && ((group === '资料类型' && tag === '新品上市') || (group === '产品阶段' && tag === '已发售'))) continue;
          const match = pattern.exec(value);
          if (!match) continue;
          // A retail Snack Bar is a venue, and a store assortment is not a mixed pack.
          if (retailVenue && group === '产品形态' && ((tag === '条状' && /^snack bars?$/iu.test(match[0])) || (tag === '混合组合' && /^assortment$/iu.test(match[0])))) continue;
          const before = value.slice(0, match.index);
          // 判断匹配词所在分句的推测，不让后半句的潜在效果掩盖前半句的已描述事实。
          const segmentStart = Math.max(before.lastIndexOf(','), before.lastIndexOf('，'), before.lastIndexOf('；')) + 1;
          const segmentEndMatch = value.slice(match.index).search(/[,，；]/u);
          const segmentEnd = segmentEndMatch < 0 ? value.length : match.index + segmentEndMatch;
          const segment = value.slice(segmentStart, segmentEnd);
          if (group !== '资料类型' && group !== '产品阶段' && /可能|或含有|推测|推断|假设|有望|\b(?:might|could|hypothetical|potential(?:ly)?|possible|may (?:contain|include|support|help|provide|be|improve|reduce|promote))\b/iu.test(segment)) continue;
          if (/(?:不含|未添加|不添加|未使用|不使用|没有|不具备|并非|非|无)\s*(?:任何|人工|添加的|额外)*\s*$|(?:\bwithout|\bno|\bfree of|\bnot|\bnon[- ])\s*(?:(?:added|artificial|any|additional|synthetic)\s*)*$/iu.test(before)) continue;
          if (tag === '益生菌' && /益生菌之前体/.test(value)) continue;
          // 区分机构名称、天然色素和市场减糖话题，避免把它们误当作消费场景或产品标签。
          if (group === '资料类型' && tag === '配方工艺' && /分配方/.test(value) && !/(?:产品配方|食品配方|配方研发|配方工艺)/.test(value)) continue;
          if (group === '原文场景' && tag === '办公室' && /(?:贸易促进办公室|国际贸易促进办公室|办公室[^，,。]{0,12}代表|办公室\s*\()/u.test(value)) continue;
          if (group === '添加剂角色' && tag === '着色' && /(?:光合色素|photosynthetic pigment)/iu.test(value) && !/(?:食用色素|食用色料|着色剂|food colou?r|food dyes?)/iu.test(value)) continue;
          if (group === '营养宣称' && tag === '低糖' && /降$/.test(before)) continue;
          if ((field === 'title' || field === 'coreFacts') && group === '营养与功能原料' && tag === '蛋白' && /phenolic/i.test(`${input.originalTitle || ''} ${input.originalCoreFacts || ''}`) && !/protein|albumin/i.test(`${input.originalTitle || ''} ${input.originalCoreFacts || ''}`)) continue;
          add(group, tag, field, text, offset, offset + value.length);
        }
      }
      if (multiple) continue;
      for (const [region, country, pattern] of places) {
        const match = pattern.exec(value); if (!match) continue;
        const near = value.slice(Math.max(0, match.index - 100), match.index + match[0].length + 80);
        let role: string | undefined;
        if (/(?:研究对象|受试者|participants? from|study population)/iu.test(near)) role = '研究人群地区';
        else if (/(?:法规适用|regulations? appl(?:y|ies)|legislation in)/iu.test(near)) role = '法规适用地区';
        else if (/(?:原料目标市场|ingredient.{0,30}target market)/iu.test(near)) role = '原料目标市场';
        else if (/(?:在.{0,25}(?:发售|上市|销售)|(?:发售|上市|开售).{0,20}(?:于|在)|(?:available|sold|launch(?:ed|es)?|debut(?:ed|s)?|introduced).{0,45}\bin\b)/iu.test(near)) role = '实际上市市场';
        if (!role) continue;
        if (prototype && role === '实际上市市场') continue;
        if (role === '实际上市市场' && /计划|拟上市|即将|\b(?:will|plans? to|scheduled to|soon)\b/iu.test(near)) continue;
        add('市场角色', role, field, text, offset, offset + value.length);
        add('地区层级', region, field, text, offset, offset + value.length);
        if (!result.markets.some(m => m.role === role && m.country === country && m.region === region)) {
          const evidenceIndex = result.evidence.length;
          result.evidence.push({ group: '地区层级', value: region, field, quote: value, start: offset, end: offset + value.length,
            sourceUrl: input.sourceUrl || '', origin: 'automatic', status: '待人工确认', subject: input.originalTitle || input.title });
          result.markets.push({ role, region, country, evidenceIndex });
        }
      }
    }
  }
  if (input.sourceRegion && input.sourceRegion !== '全球' && input.sourceRegion !== '未知') {
    let region = input.sourceRegion;
    if (/^(日本|韩国|日韩)$/.test(region)) region = '日韩';
    if (/^(美国|加拿大|北美)$/.test(region)) region = '北美';
    if (/^(澳大利亚|新西兰|澳新)$/.test(region)) region = '澳新';
    if ((TAG_DICTIONARY['地区层级'] as readonly string[]).includes(region) && region !== '待确认') {
      const quote = input.sourceRegion;
      const evidenceIndex = add('市场角色', '媒体覆盖地区', 'sourceRegion', quote, 0, quote.length)!;
      add('地区层级', region, 'sourceRegion', quote, 0, quote.length);
      result.markets.push({ role: '媒体覆盖地区', region, country: '', evidenceIndex });
    }
  }
  if (!result.evidence.length) result.notes.push('现有原文未提供足够明确的打标依据，标签留空。');
  if (result.groups['营养宣称']?.length) result.notes.push('营养宣称来自原文，宣称依据与适用标准待核查，不代表成品测试结论。');
  result.primaryMaterialType = result.groups['资料类型']?.[0] ?? null;
  return result;
}

export function legacyTagProjection(tagging: ControlledTagging) {
  return {
    categoryTags: tagging.groups['食品品类'] ?? [], flavorTags: tagging.groups['风味'] ?? [],
    ingredientTags: tagging.groups['营养与功能原料'] ?? [],
    audienceTags: tagging.groups['原文人群'] ?? [], scenarioTags: tagging.groups['原文场景'] ?? [],
    regionTags: [...new Set(tagging.markets.filter(m => m.role === '实际上市市场').map(m => m.region))],
    channelTags: [] as string[], priceBandTags: [] as string[],
  };
}
export function assertAllowedLegacyTags(input: Record<string, unknown>): void {
  for (const [field, group] of Object.entries(LEGACY_TAG_GROUPS)) {
    const values = input[field];
    if (values === undefined) continue;
    if (!Array.isArray(values) || values.some(v => typeof v !== 'string' || !(TAG_DICTIONARY[group] as readonly string[]).includes(v))) {
      throw new Error(field + ' 只能使用附件「' + group + '」中的标签');
    }
  }
  for (const field of ['channelTags', 'priceBandTags']) {
    if (input[field] !== undefined && (!Array.isArray(input[field]) || (input[field] as unknown[]).length)) throw new Error('附件未定义渠道或价格标签，不能添加此类标签');
  }
}
