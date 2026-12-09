// 标签值以用户附件和明确指定的品类修订为准；同义词仅用于匹配。
export const TAG_DICTIONARY = {
  "资料类型": [
    "新品上市",
    "原料创新",
    "配方工艺",
    "行业趋势",
    "消费者研究",
    "成品测试",
    "法规动态"
  ],
  "创新类型": [
    "全新产品",
    "新口味",
    "配方升级",
    "新形态",
    "新规格",
    "新包装",
    "新市场上市",
    "季节限定"
  ],
  "产品阶段": [
    "供应商应用样品",
    "概念展示",
    "已宣布",
    "计划上市",
    "已发售",
    "阶段未披露"
  ],
  "市场角色": [
    "媒体覆盖地区",
    "实际上市市场",
    "原料目标市场",
    "研究人群地区",
    "法规适用地区"
  ],
  "地区层级": [
    "中国",
    "日韩",
    "东南亚",
    "南亚及其他亚太",
    "北美",
    "欧洲",
    "澳新",
    "拉美",
    "中东",
    "非洲",
    "全球",
    "待确认"
  ],
  "食品品类": [
    "饼干",
    "膨化零食",
    "糖果",
    "巧克力",
    "坚果籽类",
    "水果零食",
    "肉类零食",
    "豆制零食",
    "魔芋零食",
    "海苔",
    "谷物棒",
    "乳类零食",
    "果冻",
    "烘焙零食",
    "酱",
    "其他"
  ],
  "产品形态": [
    "脆片",
    "脆球",
    "条状",
    "颗粒",
    "夹心",
    "涂层",
    "软糖",
    "咀嚼片",
    "凝胶",
    "挤压泥",
    "冻干块",
    "混合组合",
    "其他"
  ],
  "产品基底": [
    "谷物",
    "薯类",
    "豆类",
    "魔芋",
    "水果",
    "蔬菜",
    "肉类",
    "水产",
    "乳制品",
    "坚果籽类",
    "复合基底",
    "未披露"
  ],
  "营养与功能原料": [
    "蛋白",
    "膳食纤维",
    "抗性淀粉",
    "益生元",
    "益生菌",
    "后生元",
    "维生素",
    "矿物质",
    "植物提取物",
    "功能油脂",
    "其他"
  ],
  "甜味体系": [
    "蔗糖",
    "其他糖类",
    "糖醇",
    "高倍甜味剂",
    "其他甜味原料",
    "复配体系",
    "未披露"
  ],
  "添加剂角色": [
    "甜味",
    "乳化",
    "增稠或凝胶",
    "膨松",
    "抗氧化",
    "防腐",
    "着色",
    "风味",
    "其他"
  ],
  "加工工艺": [
    "烘焙",
    "挤压膨化",
    "油炸",
    "非油炸干燥",
    "冻干",
    "发酵",
    "充气",
    "包埋",
    "涂层",
    "复合工艺",
    "未披露"
  ],
  "风味": [
    "麻辣",
    "甜辣",
    "酸辣",
    "酸甜",
    "咸鲜",
    "奶香",
    "果味",
    "坚果香",
    "可可",
    "烘烤香",
    "地方风味",
    "复合风味"
  ],
  "口感": [
    "酥脆",
    "硬脆",
    "松脆",
    "韧或耐嚼",
    "软糯",
    "绵密",
    "顺滑",
    "爆浆",
    "颗粒感",
    "其他"
  ],
  "营养宣称": [
    "高蛋白",
    "高纤维",
    "低糖",
    "无糖",
    "低脂",
    "低能量",
    "营养强化",
    "其他原文宣称"
  ],
  "健康主题": [
    "营养补充",
    "肠道或消化",
    "饱腹或体重管理",
    "骨骼",
    "皮肤或美容",
    "情绪或睡眠",
    "其他"
  ],
  "原文人群": [
    "明确年龄段",
    "女性",
    "男性",
    "一般成年人",
    "儿童",
    "老年人",
    "专业运动人群",
    "特定人群",
    "未披露"
  ],
  "原文场景": [
    "办公室",
    "通勤",
    "早餐",
    "下午加餐",
    "居家休闲",
    "旅行或户外",
    "运动相关",
    "睡前",
    "其他",
    "未披露"
  ],
  "消费任务": [
    "解馋",
    "补充营养",
    "缓解饥饿",
    "便携食用",
    "分享",
    "控制份量",
    "其他"
  ]
} as const;

export type TagGroup = keyof typeof TAG_DICTIONARY;
export interface TagEvidence {
  group: TagGroup; value: string; field: 'originalTitle' | 'originalCoreFacts' | 'title' | 'coreFacts' | 'sourceRegion' | 'articleBody';
  quote: string; start: number; end: number; sourceUrl: string;
  origin: 'automatic'; status: '待人工确认'; subject: string;
}
export interface TagGroupEdit {
  group: TagGroup;
  before: string[];
  values: string[];
}
export interface ControlledTagging {
  manuallyAdded?: Partial<Record<TagGroup, string[]>>;
  version: string;
  primaryMaterialType: string | null;
  groups: Partial<Record<TagGroup, string[]>>;
  evidence: TagEvidence[];
  markets: { role: string; region: string; country: string; evidenceIndex: number }[];
  notes: string[];
}
export const TAG_SPEC_VERSION = '新品提案资料标签与引用规范_v1/2026-11-24';
export const LEGACY_TAG_GROUPS = {
  categoryTags: '食品品类', flavorTags: '风味', ingredientTags: '营养与功能原料',
  audienceTags: '原文人群', scenarioTags: '原文场景', regionTags: '地区层级',
} as const;
