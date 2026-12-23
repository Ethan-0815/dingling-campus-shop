import { expect, it } from 'vitest';
import { STORES } from './catalog';
import { EVENTS } from './events';

it('五家店每家五件商品，保留原饮品的成本和整数元标价', () => {
  expect(STORES.map((s) => s.id)).toEqual([
    'drinks',
    'stationery',
    'convenience',
    'fruit',
    'books',
  ]);
  expect(STORES[0].products[0]).toMatchObject({ name: '矿泉水', cost: 2, suggestedPrice: 3 });
  expect(STORES[4].products.map((p) => p.name)).toEqual([
    '教辅书',
    '小说',
    '漫画',
    '杂志',
    '练习册',
  ]);
  expect(new Set(STORES.flatMap((s) => s.products.map((p) => p.id))).size).toBe(25);
  for (const store of STORES) {
    expect(store.products).toHaveLength(5);
    for (const p of store.products) {
      expect(p.cost).toBeLessThan(p.suggestedPrice);
      expect(Number.isInteger(p.suggestedPrice)).toBe(true);
      expect(p.maxPrice).toBeGreaterThan(p.suggestedPrice);
    }
  }
});

it('十二种校情各有商品的价格接受度差异', () => {
  expect(new Set(EVENTS.map((e) => e.id)).size).toBe(12);
  for (const e of EVENTS) expect(Object.keys(e.productPrice ?? {}).length).toBeGreaterThan(0);
});
