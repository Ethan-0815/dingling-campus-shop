import { describe, expect, it } from 'vitest';
import {
  EVENTS,
  STORES,
  getEvent,
  getProduct,
  getStore,
  type EventId,
  type ProductId,
  type StoreId,
} from './index';

describe('冻结目录：店铺与商品', () => {
  it('三家店按饮品店、文具店、便利店排序，名称正确且各有三件商品', () => {
    expect(STORES.map((store) => store.id)).toEqual(['drinks', 'stationery', 'convenience']);
    expect(STORES.map((store) => store.name)).toEqual(['饮品店', '文具店', '便利店']);
    expect(STORES.map((store) => store.shortName)).toEqual(['饮品小铺', '文具小铺', '便利小铺']);

    for (const store of STORES) {
      expect(store.products).toHaveLength(3);
      expect(store.tagline.trim().length).toBeGreaterThan(0);
      expect(store.description.trim().length).toBeGreaterThan(0);
      for (const product of store.products) {
        expect(product.storeId).toBe(store.id);
      }
    }
  });

  it('九件商品的 id、名称、进价、建议价、基准需求与顺序完全匹配冻结表', () => {
    const expected = [
      ['drinks', 'water', '矿泉水', 2, 3, 12],
      ['drinks', 'lemon-tea', '柠檬茶', 3, 5, 9],
      ['drinks', 'box-milk', '盒装牛奶', 4, 6, 7],
      ['stationery', 'gel-pen', '中性笔', 1, 2, 16],
      ['stationery', 'notebook', '笔记本', 4, 6, 8],
      ['stationery', 'folder', '文件夹', 3, 5, 7],
      ['convenience', 'bread', '面包', 3, 5, 8],
      ['convenience', 'bottled-milk', '瓶装牛奶', 4, 6, 7],
      ['convenience', 'chips', '薯片', 2, 4, 8],
    ] as const;

    const actual = STORES.flatMap((store) =>
      store.products.map((product) => [
        store.id,
        product.id,
        product.name,
        product.cost,
        product.suggestedPrice,
        product.baseDemand,
      ]),
    );
    expect(actual).toEqual(expected);
    expect(new Set(actual.map((row) => row[1])).size).toBe(9);
  });

  it('getStore、getProduct 返回目录中的精确配置，并拒绝未知 id', () => {
    for (const store of STORES) {
      expect(getStore(store.id)).toBe(store);
      for (const product of store.products) {
        expect(getProduct(product.id)).toBe(product);
      }
    }
    expect(() => getStore('unknown' as StoreId)).toThrow(RangeError);
    expect(() => getProduct('unknown' as ProductId)).toThrow(RangeError);
  });
});

describe('冻结目录：8 个校园事件', () => {
  const expected = [
    {
      id: 'sports-meet',
      name: '运动会',
      kind: 'positive',
      impacts: { drinks: 1.50, stationery: 1.15, convenience: 1.30 },
    },
    {
      id: 'rain',
      name: '连续降雨',
      kind: 'negative',
      impacts: { drinks: 0.70, stationery: 0.75, convenience: 0.80 },
    },
    {
      id: 'finals-week',
      name: '期末考试周',
      kind: 'positive',
      impacts: { drinks: 1.10, stationery: 1.60, convenience: 1.15 },
    },
    {
      id: 'culture-festival',
      name: '校园文化节',
      kind: 'positive',
      impacts: { drinks: 1.30, stationery: 1.15, convenience: 1.35 },
    },
    {
      id: 'heatwave',
      name: '高温预警',
      kind: 'mixed',
      impacts: { drinks: 1.60, stationery: 0.80, convenience: 1.20 },
    },
    {
      id: 'club-recruitment',
      name: '社团招新周',
      kind: 'positive',
      impacts: { drinks: 1.15, stationery: 1.40, convenience: 1.20 },
    },
    {
      id: 'power-outage',
      name: '停电检修',
      kind: 'negative',
      impacts: { drinks: 0.75, stationery: 0.90, convenience: 0.70 },
    },
    {
      id: 'cafeteria-closed',
      name: '食堂停餐',
      kind: 'mixed',
      impacts: { drinks: 1.10, stationery: 0.95, convenience: 1.50 },
    },
  ] as const;

  it('id、名称、kind 与顺序完全匹配冻结表', () => {
    expect(EVENTS.map((event) => event.id)).toEqual(expected.map((row) => row.id));
    expect(EVENTS.map((event) => event.name)).toEqual(expected.map((row) => row.name));
    expect(EVENTS.map((event) => event.kind)).toEqual(expected.map((row) => row.kind));

    for (const event of EVENTS) {
      expect(event.description.trim().length).toBeGreaterThan(0);
      expect(getEvent(event.id)).toBe(event);
    }
  });

  it('每个事件的三店倍率精确等于确认表，且没有店铺是无效的 ×1', () => {
    for (const [index, event] of EVENTS.entries()) {
      expect(event.impacts).toEqual(expected[index]!.impacts);
      for (const store of STORES) {
        expect(event.impacts[store.id]).not.toBe(1);
        expect(event.impacts[store.id]).toBeGreaterThan(0);
      }
    }
  });

  it('kind 与实际影响方向一致：positive 全店大于1、negative 全店小于1、mixed 有增有减', () => {
    for (const event of EVENTS) {
      const values = STORES.map((store) => event.impacts[store.id]);
      if (event.kind === 'positive') {
        expect(values.every((value) => value > 1)).toBe(true);
      } else if (event.kind === 'negative') {
        expect(values.every((value) => value < 1)).toBe(true);
      } else {
        expect(values.some((value) => value > 1)).toBe(true);
        expect(values.some((value) => value < 1)).toBe(true);
      }
    }
  });

  it('getEvent 拒绝未知 id', () => {
    expect(() => getEvent('unknown' as EventId)).toThrow(RangeError);
  });
});
