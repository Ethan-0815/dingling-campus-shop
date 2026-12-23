import type { ProductConfig, ProductId, StoreConfig, StoreId } from './contract';

/**
 * 《项目边界基线 v1.0》冻结的店铺与商品目录。
 * 数组顺序就是界面默认展示顺序：饮品店、文具店、便利店。
 */
export const STORES: readonly StoreConfig[] = [
  {
    id: 'drinks',
    name: '饮品店',
    shortName: '饮品小铺',
    tagline: '一瓶清爽，承包课间的快乐',
    description: '冰柜里的校园人气饮品，晴雨冷暖都能卖出自己的节奏。',
    products: [
      {
        id: 'water',
        storeId: 'drinks',
        name: '矿泉水',
        cost: 2,
        suggestedPrice: 3,
        baseDemand: 12,
      },
      {
        id: 'lemon-tea',
        storeId: 'drinks',
        name: '柠檬茶',
        cost: 3,
        suggestedPrice: 5,
        baseDemand: 9,
      },
      {
        id: 'box-milk',
        storeId: 'drinks',
        name: '盒装牛奶',
        cost: 4,
        suggestedPrice: 6,
        baseDemand: 7,
      },
    ],
  },
  {
    id: 'stationery',
    name: '文具店',
    shortName: '文具小铺',
    tagline: '笔尖沙沙，写下今天的小目标',
    description: '从一支笔到一本笔记，陪同学们把灵感装进口袋。',
    products: [
      {
        id: 'gel-pen',
        storeId: 'stationery',
        name: '中性笔',
        cost: 1,
        suggestedPrice: 2,
        baseDemand: 16,
      },
      {
        id: 'notebook',
        storeId: 'stationery',
        name: '笔记本',
        cost: 4,
        suggestedPrice: 6,
        baseDemand: 8,
      },
      {
        id: 'folder',
        storeId: 'stationery',
        name: '文件夹',
        cost: 3,
        suggestedPrice: 5,
        baseDemand: 7,
      },
    ],
  },
  {
    id: 'convenience',
    name: '便利店',
    shortName: '便利小铺',
    tagline: '课间十分钟，补给刚刚好',
    description: '面包、牛奶和小零食，照顾每一个赶时间的课间。',
    products: [
      {
        id: 'bread',
        storeId: 'convenience',
        name: '面包',
        cost: 3,
        suggestedPrice: 5,
        baseDemand: 8,
      },
      {
        id: 'bottled-milk',
        storeId: 'convenience',
        name: '瓶装牛奶',
        cost: 4,
        suggestedPrice: 6,
        baseDemand: 7,
      },
      {
        id: 'chips',
        storeId: 'convenience',
        name: '薯片',
        cost: 2,
        suggestedPrice: 4,
        baseDemand: 8,
      },
    ],
  },
];

const STORE_BY_ID: ReadonlyMap<StoreId, StoreConfig> = new Map(
  STORES.map((store) => [store.id, store]),
);

const PRODUCT_BY_ID: ReadonlyMap<ProductId, ProductConfig> = new Map(
  STORES.flatMap((store) => store.products).map((product) => [product.id, product]),
);

/** 按 id 取店铺；运行时传入未知 id 时显式抛错，而不是返回半成品状态。 */
export function getStore(storeId: StoreId): StoreConfig {
  const store = STORE_BY_ID.get(storeId);
  if (!store) {
    throw new RangeError(`未知店铺：${String(storeId)}`);
  }
  return store;
}

/** 按 id 取商品；返回的是冻结目录中的商品配置。 */
export function getProduct(productId: ProductId): ProductConfig {
  const product = PRODUCT_BY_ID.get(productId);
  if (!product) {
    throw new RangeError(`未知商品：${String(productId)}`);
  }
  return product;
}
