import type { Difficulty, ProductConfig, ProductId, StoreConfig, StoreId } from './contract';
type Seed = Omit<ProductConfig, 'storeId'>;
const product = (
  id: ProductId,
  name: string,
  cost: number,
  suggestedPrice: number,
  baseDemand: number,
  priceElasticity: number,
  options: Partial<Seed> = {},
): Seed => ({
  id,
  name,
  cost,
  suggestedPrice,
  baseDemand,
  priceElasticity,
  maxPrice: suggestedPrice + priceElasticity * (suggestedPrice - cost),
  shelfLife: null,
  space: 1,
  ...options,
});
const configs: Array<Omit<StoreConfig, 'products'> & { rows: Seed[] }> = [
  {
    id: 'drinks',
    name: '饮品店',
    shortName: '饮品小铺',
    tagline: '一瓶清爽，承包课间的快乐',
    description: '冷暖天气，各有畅销饮品。',
    capacity: 38,
    rows: [
      product('water', '矿泉水', 2, 3, 12, 2.2),
      product('lemon-tea', '柠檬茶', 3, 5, 9, 1.65),
      product('box-milk', '盒装牛奶', 4, 6, 7, 2, { shelfLife: 3 }),
      product('cola', '可乐', 3, 5, 8, 1.8),
      product('sports-drink', '运动饮料', 4, 7, 6, 1.4),
    ],
  },
  {
    id: 'stationery',
    name: '文具店',
    shortName: '文具小铺',
    tagline: '笔尖沙沙，写下今天的小目标',
    description: '陪同学们把灵感装进口袋。',
    capacity: 50,
    rows: [
      product('gel-pen', '中性笔', 1, 2, 16, 2),
      product('notebook', '笔记本', 4, 6, 8, 1.6, { space: 2 }),
      product('folder', '文件夹', 3, 5, 7, 1.9),
      product('eraser', '橡皮', 1, 2, 10, 2.2),
      product('correction-tape', '修正带', 2, 4, 6, 1.7),
    ],
  },
  {
    id: 'convenience',
    name: '便利店',
    shortName: '便利小铺',
    tagline: '课间十分钟，补给刚刚好',
    description: '小店里的课间补给。',
    capacity: 33,
    rows: [
      product('bread', '面包', 3, 5, 8, 2, { shelfLife: 2 }),
      product('bottled-milk', '瓶装牛奶', 4, 6, 7, 1.8, { shelfLife: 3 }),
      product('chips', '薯片', 2, 4, 8, 1.5),
      product('instant-noodles', '泡面', 3, 5, 7, 2.1),
      product('chocolate', '巧克力', 3, 5, 6, 1.6),
    ],
  },
  {
    id: 'fruit',
    name: '水果店',
    shortName: '水果小铺',
    tagline: '新鲜水果，课间加点甜',
    description: '按时上新，临期灵活清仓。',
    capacity: 34,
    rows: [
      product('apple', '苹果', 2, 4, 9, 2, { shelfLife: 3 }),
      product('banana', '香蕉', 2, 4, 9, 1.8, { shelfLife: 2 }),
      product('orange', '橙子', 3, 5, 8, 1.7, { shelfLife: 4 }),
      product('grapes', '葡萄', 4, 7, 6, 1.45, { shelfLife: 2 }),
      product('strawberry', '草莓', 5, 8, 5, 1.6, { shelfLife: 2 }),
    ],
  },
  {
    id: 'books',
    name: '书店',
    shortName: '校园书店',
    tagline: '翻开一页，发现新世界',
    description: '读物与练习册各有需求。',
    capacity: 56,
    rows: [
      product('textbook', '教辅书', 8, 12, 5, 1.5, { space: 3 }),
      product('novel', '小说', 6, 9, 5, 1.9, { space: 2 }),
      product('comic', '漫画', 5, 8, 6, 2.2, { space: 2 }),
      product('magazine', '杂志', 3, 5, 5, 2, { space: 2 }),
      product('workbook', '练习册', 5, 7, 7, 2.4, { space: 2 }),
    ],
  },
];
export const STORES: readonly StoreConfig[] = configs.map(({ rows, ...store }) => ({
  ...store,
  products: rows.map((row) => ({ ...row, storeId: store.id })),
}));
const stores = new Map(STORES.map((s) => [s.id, s]));
const products = new Map(STORES.flatMap((s) => s.products).map((p) => [p.id, p]));
export function getStore(id: StoreId): StoreConfig {
  const value = stores.get(id);
  if (!value) throw new RangeError(`未知店铺：${id}`);
  return value;
}
export function getProduct(id: ProductId): ProductConfig {
  const value = products.get(id);
  if (!value) throw new RangeError(`未知商品：${id}`);
  return value;
}
const budget: Record<StoreId, [number, number]> = {
  drinks: [130, 59],
  stationery: [110, 47],
  convenience: [110, 53],
  fruit: [120, 59],
  books: [165, 59],
};
const difficultyRules = { easy: [1.35, 0.75, 10], standard: [1, 1, 20], hard: [0.86, 1.15, 30] };
export function getRules(storeId: StoreId, difficulty: Difficulty = 'standard') {
  getStore(storeId);
  if (!Object.hasOwn(difficultyRules, difficulty)) throw new RangeError('未知难度。');
  const [capital, rent] = budget[storeId];
  const [capitalRatio, rentRatio, noisePercent] = difficultyRules[difficulty];
  return {
    initialCash: Math.round(capital * capitalRatio) * 10,
    rent: Math.round(rent * rentRatio) * 10,
    noisePercent,
  };
}
