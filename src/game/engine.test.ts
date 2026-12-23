import { describe, expect, it } from 'vitest';
import {
  EVENTS,
  INITIAL_CASH,
  MAX_PRICE,
  MIN_PRICE,
  STORES,
  TOTAL_DAYS,
  acknowledgeReceipt,
  buyStock,
  computePriceFactor,
  createGame,
  getCurrentEvent,
  getDemandForecast,
  getEvent,
  getEventMultiplier,
  getInventoryValue,
  getNoisePercent,
  getProduct,
  getStore,
  getSummary,
  getTotalAssets,
  settleDay,
  updatePrice,
  type DayProductLine,
  type DayRecord,
  type EventId,
  type GameState,
  type ProductId,
  type StoreId,
} from './index';

const ALL_PRODUCT_IDS: readonly ProductId[] = STORES.flatMap((store) =>
  store.products.map((product) => product.id),
);

function mustBuy(state: GameState, productId: ProductId, quantity: number): GameState {
  const result = buyStock(state, productId, quantity);
  if (!result.ok) {
    throw new Error(`测试进货失败：${productId} × ${quantity} → ${result.reason}`);
  }
  return result.state;
}

function zeroProductNumbers(): Record<ProductId, number> {
  const values = {} as Record<ProductId, number>;
  for (const id of ALL_PRODUCT_IDS) {
    values[id] = 0;
  }
  return values;
}

function findSeedForFirstEvent(eventId: EventId, storeId: StoreId = 'drinks'): number {
  for (let seed = 0; seed < 2000; seed += 1) {
    if (createGame(storeId, seed).eventOrder[0] === eventId) {
      return seed;
    }
  }
  throw new Error(`找不到首日事件为 ${eventId} 的测试种子`);
}

function roundDemand(raw: number): number {
  return Math.max(0, Math.round(raw));
}

/** 独立根据公开公式验证一天的完整结算与状态迁移。 */
function verifyDayTransition(before: GameState, after: GameState): DayRecord {
  const store = getStore(before.storeId);
  const record = after.records[after.records.length - 1];
  expect(record).toBeDefined();
  if (!record) {
    throw new Error('结算后没有日记录');
  }

  expect(record.day).toBe(before.day);
  expect(record.eventId).toBe(before.eventOrder[before.day - 1]);
  const event = getEvent(record.eventId);
  const multiplier = event.impacts[before.storeId];
  expect(record.eventMultiplier).toBe(multiplier);
  expect(record.lines.map((line) => line.productId)).toEqual(
    store.products.map((product) => product.id),
  );

  const previousRecord = before.records[before.records.length - 1];
  const openingCash = previousRecord ? previousRecord.closingCash : INITIAL_CASH;
  expect(record.openingCash).toBe(openingCash);

  let purchaseSpend = 0;
  let totalRevenue = 0;
  let totalCogs = 0;
  let inventoryValue = 0;

  for (const [index, product] of store.products.entries()) {
    const line = record.lines[index] as DayProductLine;
    const price = before.prices[product.id];
    const priceFactor = computePriceFactor(product, price);
    const noisePercent = getNoisePercent(before.seed, before.day, product.id);
    const noiseFactor = noisePercent / 100;
    const openingStock = before.inventory[product.id] - before.purchasedToday[product.id];
    const purchasedQty = before.purchasedToday[product.id];
    const stockBeforeSale = openingStock + purchasedQty;
    const noEventDemand = roundDemand(product.baseDemand * priceFactor * noiseFactor);
    const demand = roundDemand(product.baseDemand * priceFactor * multiplier * noiseFactor);
    const sold = Math.min(demand, stockBeforeSale);
    const revenue = sold * price;
    const cogs = sold * product.cost;
    const leftover = stockBeforeSale - sold;

    expect(line).toEqual({
      productId: product.id,
      name: product.name,
      cost: product.cost,
      suggestedPrice: product.suggestedPrice,
      price,
      unitMargin: price - product.cost,
      openingStock,
      purchasedQty,
      stockBeforeSale,
      priceFactor,
      noisePercent,
      noEventDemand,
      demand,
      sold,
      leftover,
      revenue,
      cogs,
      grossProfit: revenue - cogs,
      stockout: demand > stockBeforeSale,
    });

    purchaseSpend += purchasedQty * product.cost;
    totalRevenue += revenue;
    totalCogs += cogs;
    inventoryValue += leftover * product.cost;
  }

  const profit = totalRevenue - totalCogs;
  const closingCash = openingCash - purchaseSpend + totalRevenue;
  expect(record.purchaseSpend).toBe(purchaseSpend);
  expect(record.totalRevenue).toBe(totalRevenue);
  expect(record.totalCogs).toBe(totalCogs);
  expect(record.profit).toBe(profit);
  expect(record.closingCash).toBe(closingCash);
  expect(record.closingCash).toBe(before.cash + totalRevenue);
  expect(record.inventoryValue).toBe(inventoryValue);
  expect(record.totalAssets).toBe(closingCash + inventoryValue);
  expect(record.lines.reduce((sum, line) => sum + line.grossProfit, 0)).toBe(profit);

  expect(after.records.length).toBe(before.records.length + 1);
  expect(after.records.slice(0, -1)).toEqual(before.records);
  expect(after.seed).toBe(before.seed);
  expect(after.storeId).toBe(before.storeId);
  expect(after.version).toBe(1);
  expect(after.eventOrder).toEqual(before.eventOrder);

  const expectedInventory = { ...before.inventory };
  for (const line of record.lines) {
    expectedInventory[line.productId] = line.leftover;
  }
  expect(after.cash).toBe(closingCash);
  expect(after.inventory).toEqual(expectedInventory);
  expect(after.pendingReceipt).toBe(before.day);
  expect(after.purchasedToday).toEqual(zeroProductNumbers());

  if (before.day < TOTAL_DAYS) {
    expect(after.day).toBe(before.day + 1);
    expect(after.status).toBe('playing');
  } else {
    expect(after.day).toBe(TOTAL_DAYS);
    expect(after.status).toBe('finished');
  }
  return record;
}

/**
 * 可执行的“充足库存”策略：按当前事件与售价的预测上界（噪声110%）补足库存。
 * 只使用公开预测 API，不偷看内部随机结果。
 */
function playStockedWeek(storeId: StoreId, seed: number, jsonRoundTrip = false): GameState {
  const store = getStore(storeId);
  let state = createGame(storeId, seed);

  for (let day = 1; day <= TOTAL_DAYS; day += 1) {
    expect(state.day).toBe(day);
    expect(state.status).toBe('playing');
    expect(state.pendingReceipt).toBeNull();
    expect(state.records).toHaveLength(day - 1);
    expect(getCurrentEvent(state).id).toBe(state.eventOrder[day - 1]);
    expect(getEventMultiplier(state)).toBe(getCurrentEvent(state).impacts[storeId]);

    for (const product of store.products) {
      const forecast = getDemandForecast(state, product.id);
      const needed = Math.max(0, forecast.maxDemand - state.inventory[product.id]);
      if (needed > 0) {
        state = mustBuy(state, product.id, needed);
      }
    }

    if (jsonRoundTrip && day === 2) {
      // 模拟 localStorage：丢掉所有对象引用，只保留 JSON 可表达的数据。
      state = JSON.parse(JSON.stringify(state)) as GameState;
    }

    const beforeSettle = structuredClone(state);
    const settled = settleDay(state);
    const record = verifyDayTransition(beforeSettle, settled);
    expect(record.lines.every((line) => !line.stockout)).toBe(true);
    expect(record.lines.every((line) => line.sold > 0)).toBe(true);

    // 已结算但未收下小票：所有会改变经营状态的入口都必须拒绝。
    expect(settled.pendingReceipt).toBe(day);
    expect(settled.cash).toBe(record.closingCash);
    expect(() => settleDay(settled)).toThrow();
    expect(() => updatePrice(settled, store.products[0]!.id, 2)).toThrow();
    expect(buyStock(settled, store.products[0]!.id, 1)).toEqual({
      ok: false,
      reason: 'locked',
      state: settled,
    });

    const acknowledged = acknowledgeReceipt(settled);
    expect(acknowledged.pendingReceipt).toBeNull();
    expect(acknowledged.cash).toBe(record.closingCash);
    expect(acknowledged.records).toHaveLength(day);
    expect(acknowledgeReceipt(acknowledged)).toBe(acknowledged);
    state = acknowledged;
  }

  expect(state.status).toBe('finished');
  expect(state.day).toBe(TOTAL_DAYS);
  expect(state.pendingReceipt).toBeNull();
  expect(state.records).toHaveLength(TOTAL_DAYS);
  return state;
}

describe('computePriceFactor：定价公式', () => {
  it('所有商品在建议零售价时价格因子恰为 1', () => {
    for (const store of STORES) {
      for (const product of store.products) {
        expect(computePriceFactor(product, product.suggestedPrice)).toBe(1);
        expect(computePriceFactor(product.id, product.suggestedPrice)).toBe(1);
      }
    }
  });

  it('价格因子严格使用 1.8 次幂，并只在超过 3 时封顶', () => {
    const water = getProduct('water');
    expect(water.suggestedPrice).toBe(3);
    expect(computePriceFactor(water, 4)).toBeCloseTo(0.5958134105899568, 14);
    expect(computePriceFactor(water, 5)).toBeCloseTo(0.3987238835693844, 14);
    expect(computePriceFactor(water, 6)).toBeCloseTo(0.2871745887492587, 14);
    expect(computePriceFactor(water, 99)).toBeCloseTo(0.0018478848641740662, 15);
    // 售价2：原值 (3/2)^1.8≈2.0747，未封顶；售价1：原值 (3)^1.8≈7.2247，被封顶为3。
    expect(computePriceFactor(water, 2)).toBeCloseTo(2.0747428008338877, 14);
    expect(computePriceFactor(water, 2)).toBeLessThan(3);
    expect(computePriceFactor(water, 1)).toBe(3);
    expect(computePriceFactor('box-milk', 1)).toBe(3);
    expect(computePriceFactor(water, 1)).toBeLessThanOrEqual(3);

    // ProductConfig 和 ProductId 两种调用方式完全等价。
    expect(computePriceFactor('water', 4)).toBe(computePriceFactor(water, 4));
    // 笔记本建议价6元、售价3元：原值 2^1.8≈3.482，同样被封顶为3。
    expect((6 / 3) ** 1.8).toBeGreaterThan(3);
    expect(computePriceFactor(getProduct('notebook'), 3)).toBe(3);
    // 售价4元时原值 1.5^1.8≈2.0747，未封顶，也可用于验证非矿泉水商品的幂次。
    expect(computePriceFactor(getProduct('notebook'), 4)).toBeCloseTo((6 / 4) ** 1.8, 14);
  });

  it('售价越高价格因子不升，且高价区严格下降', () => {
    const water = getProduct('water');
    let previous = computePriceFactor(water, 2);
    for (let price = 3; price <= MAX_PRICE; price += 1) {
      const current = computePriceFactor(water, price);
      expect(current).toBeLessThan(previous);
      expect(current).toBeGreaterThan(0);
      previous = current;
    }
  });

  it('只接受 1–99 的整数售价', () => {
    const water = getProduct('water');
    for (const invalid of [0, -1, 100, 1000, 2.5, Number.NaN, Infinity, -Infinity]) {
      expect(() => computePriceFactor(water, invalid)).toThrow(RangeError);
    }
    expect(MIN_PRICE).toBe(1);
    expect(MAX_PRICE).toBe(99);
  });
});

describe('createGame：初始状态与种子', () => {
  it('三店初始状态完全符合基线：100元、第1天、零库存、建议价预填', () => {
    const zero = zeroProductNumbers();
    for (const store of STORES) {
      const state = createGame(store.id, 20261223);
      expect(state.version).toBe(1);
      expect(state.storeId).toBe(store.id);
      expect(state.seed).toBe(20261223);
      expect(state.day).toBe(1);
      expect(state.cash).toBe(INITIAL_CASH);
      expect(state.cash).toBe(100);
      expect(state.inventory).toEqual(zero);
      expect(state.purchasedToday).toEqual(zero);
      expect(state.status).toBe('playing');
      expect(state.records).toEqual([]);
      expect(state.pendingReceipt).toBeNull();
      expect(Object.keys(state.inventory).sort()).toEqual([...ALL_PRODUCT_IDS].sort());
      expect(Object.keys(state.prices).sort()).toEqual([...ALL_PRODUCT_IDS].sort());

      for (const product of STORES.flatMap((item) => item.products)) {
        expect(state.prices[product.id]).toBe(
          product.storeId === store.id ? product.suggestedPrice : 0,
        );
      }
      expect(state.eventOrder).toHaveLength(TOTAL_DAYS);
      expect(TOTAL_DAYS).toBe(7);
      expect(new Set(state.eventOrder).size).toBe(7);
    }
  });

  it('事件序列由 seed 确定性决定；seed=0 有效且给出可复现的七日顺序', () => {
    const a = createGame('drinks', 0);
    const b = createGame('stationery', 0);
    expect(a.seed).toBe(0);
    expect(a.eventOrder).toEqual([
      'heatwave',
      'cafeteria-closed',
      'culture-festival',
      'club-recruitment',
      'power-outage',
      'rain',
      'sports-meet',
    ]);
    expect(a.eventOrder).toEqual(b.eventOrder);
    expect(createGame('drinks', 0).eventOrder).toEqual(a.eventOrder);
    expect(createGame('drinks', 1).eventOrder).not.toEqual(a.eventOrder);

    // 每局是 8 个事件无放回抽取 7 个：不重复，且至少漏掉一个事件。
    expect(a.eventOrder.every((id) => EVENTS.some((event) => event.id === id))).toBe(true);
    const omitted = EVENTS.map((event) => event.id).filter((id) => !a.eventOrder.includes(id));
    expect(omitted).toHaveLength(1);

    for (let seed = 0; seed < 128; seed += 1) {
      const state = createGame('convenience', seed);
      expect(state.eventOrder).toHaveLength(7);
      expect(new Set(state.eventOrder).size).toBe(7);
      expect(state.eventOrder.every((id) => EVENTS.some((event) => event.id === id))).toBe(true);
    }
  });

  it('seed 归一化为 uint32：小数、负数、溢出值与 NaN 都落回 32 位范围', () => {
    expect(createGame('drinks', 0).seed).toBe(0);
    expect(createGame('drinks', -1).seed).toBe(0xffff_ffff);
    expect(createGame('drinks', 0x1_0000_0000).seed).toBe(0);
    expect(createGame('drinks', 0x1_0000_0007).seed).toBe(7);
    expect(createGame('drinks', 12.9).seed).toBe(12);
    expect(createGame('drinks', Number.NaN).seed).toBe(0);
    expect(createGame('drinks', -1).eventOrder).toEqual(createGame('drinks', 0xffff_ffff).eventOrder);
    expect(createGame('drinks', 0x1_0000_0007)).toEqual(createGame('drinks', 7));
  });

  it('同 seed 建两局深相等但互不共享可变对象', () => {
    const first = createGame('stationery', 99);
    const second = createGame('stationery', 99);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    expect(first.prices).not.toBe(second.prices);
    expect(first.inventory).not.toBe(second.inventory);
    expect(first.purchasedToday).not.toBe(second.purchasedToday);
    expect(first.eventOrder).not.toBe(second.eventOrder);
    expect(first.records).not.toBe(second.records);

    const snapshot = structuredClone(second);
    first.prices.water = 99;
    first.inventory.water = 5;
    first.eventOrder[0] = 'rain';
    first.records.push({} as DayRecord);
    expect(second).toEqual(snapshot);
  });
});

describe('updatePrice：改价边界与不可变', () => {
  it('营业中可把本店商品改到 1 和 99；返回新对象且不修改原状态', () => {
    const original = createGame('drinks', 0);
    const snapshot = structuredClone(original);

    const atMin = updatePrice(original, 'water', 1);
    expect(atMin).not.toBe(original);
    expect(atMin.prices).not.toBe(original.prices);
    expect(atMin.prices.water).toBe(1);
    expect(atMin).toEqual({ ...original, prices: { ...original.prices, water: 1 } });
    expect(original).toEqual(snapshot);

    const atMax = updatePrice(atMin, 'water', 99);
    expect(atMax.prices.water).toBe(99);
    expect(atMax.prices['lemon-tea']).toBe(5);
    expect(atMin.prices.water).toBe(1);
    expect(original.prices.water).toBe(3);
    expect(atMax.cash).toBe(100);
    expect(atMax.inventory).toEqual(zeroProductNumbers());
    expect(original).toEqual(snapshot);
  });

  it('拒绝所有非法售价并原样保留状态', () => {
    const state = createGame('stationery', 7);
    const snapshot = structuredClone(state);
    for (const invalid of [0, -2, 100, 101, 1.5, 4.0001, Number.NaN, Infinity, -Infinity]) {
      expect(() => updatePrice(state, 'gel-pen', invalid)).toThrow(RangeError);
      expect(state).toEqual(snapshot);
    }
  });

  it('只能修改当前店铺商品；错店或未知商品抛错', () => {
    const drinks = createGame('drinks', 0);
    const snapshot = structuredClone(drinks);
    expect(() => updatePrice(drinks, 'gel-pen', 2)).toThrow(RangeError);
    expect(() => updatePrice(drinks, 'unknown' as ProductId, 2)).toThrow(RangeError);
    expect(drinks).toEqual(snapshot);

    expect(updatePrice(createGame('stationery', 0), 'gel-pen', 3).prices['gel-pen']).toBe(3);
    expect(() => updatePrice(createGame('stationery', 0), 'water', 3)).toThrow(RangeError);
  });

  it('待确认小票或本局已结束时不可改价；确认小票后若仍营业则恢复可改', () => {
    const settled = settleDay(createGame('drinks', 8));
    expect(settled.pendingReceipt).toBe(1);
    expect(settled.day).toBe(2);
    expect(() => updatePrice(settled, 'water', 4)).toThrow();

    const acknowledged = acknowledgeReceipt(settled);
    expect(updatePrice(acknowledged, 'water', 4).prices.water).toBe(4);

    let finalState = createGame('drinks', 0);
    for (let day = 1; day <= TOTAL_DAYS; day += 1) {
      finalState = settleDay(finalState);
      if (day < TOTAL_DAYS) {
        finalState = acknowledgeReceipt(finalState);
      }
    }
    expect(finalState.status).toBe('finished');
    expect(finalState.pendingReceipt).toBe(7);
    expect(() => updatePrice(finalState, 'water', 4)).toThrow();
    finalState = acknowledgeReceipt(finalState);
    expect(finalState.pendingReceipt).toBeNull();
    expect(finalState.status).toBe('finished');
    expect(() => updatePrice(finalState, 'water', 4)).toThrow();
  });
});

describe('buyStock：进货、资金约束与锁定', () => {
  it('成功立即扣现金、加库存、累计今日进货，且不修改入参', () => {
    const original = createGame('drinks', 0);
    const snapshot = structuredClone(original);

    const first = buyStock(original, 'water', 10);
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error(first.reason);
    expect(first.state).not.toBe(original);
    expect(first.state.cash).toBe(80);
    expect(first.state.inventory.water).toBe(10);
    expect(first.state.purchasedToday.water).toBe(10);
    expect(first.state.inventory['lemon-tea']).toBe(0);
    expect(first.state.prices).toEqual(original.prices);
    expect(first.state.records).toEqual([]);
    expect(original).toEqual(snapshot);

    const second = buyStock(first.state, 'water', 3);
    expect(second.ok).toBe(true);
    if (!second.ok) throw new Error(second.reason);
    expect(second.state.cash).toBe(74);
    expect(second.state.inventory.water).toBe(13);
    expect(second.state.purchasedToday.water).toBe(13);
    // 其它商品不受影响。
    expect(second.state.inventory['lemon-tea']).toBe(0);
    expect(second.state.purchasedToday['lemon-tea']).toBe(0);

    const third = buyStock(second.state, 'lemon-tea', 2);
    expect(third.ok).toBe(true);
    if (!third.ok) throw new Error(third.reason);
    expect(third.state.cash).toBe(74 - 6);
    expect(third.state.inventory['lemon-tea']).toBe(2);
    expect(third.state.purchasedToday['lemon-tea']).toBe(2);
    expect(third.state.inventory.water).toBe(13);
    expect(original).toEqual(snapshot);
    expect(first.state.cash).toBe(80);
  });

  it('货款恰好等于现金时可以购买并把现金用到 0', () => {
    const state = createGame('drinks', 0);
    expect(100 % 2).toBe(0);
    const result = buyStock(state, 'water', 50);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.cash).toBe(0);
    expect(result.state.inventory.water).toBe(50);
    expect(result.state.purchasedToday.water).toBe(50);
    expect(state.cash).toBe(100);

    const noCredit = buyStock(result.state, 'water', 1);
    expect(noCredit).toEqual({ ok: false, reason: 'insufficient-cash', state: result.state });
    expect(noCredit.state).toBe(result.state);
  });

  it('差 1 元无法进货：成本大于现金时原样返回且不改任何字段', () => {
    // 100 - 49×2 = 2 元，不足以支付 1 瓶柠檬茶的 3 元进价。
    const state = mustBuy(createGame('drinks', 0), 'water', 49);
    expect(state.cash).toBe(2);
    const snapshot = structuredClone(state);
    const result = buyStock(state, 'lemon-tea', 1);
    expect(result).toEqual({ ok: false, reason: 'insufficient-cash', state });
    expect(result.state).toBe(state);
    expect(state).toEqual(snapshot);
    expect(state.cash).toBe(2);
    expect(state.inventory['lemon-tea']).toBe(0);
    expect(state.inventory.water).toBe(49);

    const exactlyThree = { ...state, cash: 3 };
    const affordable = buyStock(exactlyThree, 'lemon-tea', 1);
    expect(affordable.ok).toBe(true);
    if (affordable.ok) {
      expect(affordable.state.cash).toBe(0);
      expect(affordable.state.inventory['lemon-tea']).toBe(1);
    }
  });

  it('非正整数数量一律返回 invalid-quantity 且原样返回同一个 state', () => {
    const state = createGame('drinks', 0);
    const snapshot = structuredClone(state);
    const invalidQuantities = [
      0,
      -0,
      -1,
      1.5,
      0.1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.MAX_SAFE_INTEGER + 1,
      '2' as unknown as number,
      null as unknown as number,
      undefined as unknown as number,
    ];
    for (const quantity of invalidQuantities) {
      const result = buyStock(state, 'water', quantity);
      expect(result.ok).toBe(false);
      expect(result.state).toBe(state);
      if (!result.ok) {
        expect(result.reason).toBe('invalid-quantity');
      }
    }
    expect(state).toEqual(snapshot);
  });

  it('只允许当前店铺的商品，错店或未知 id 抛错且不改状态', () => {
    const state = createGame('drinks', 0);
    const snapshot = structuredClone(state);
    expect(() => buyStock(state, 'gel-pen', 1)).toThrow(RangeError);
    expect(() => buyStock(state, 'notebook', 1)).toThrow(RangeError);
    expect(() => buyStock(state, 'unknown' as ProductId, 1)).toThrow(RangeError);
    expect(state).toEqual(snapshot);

    const stationery = createGame('stationery', 0);
    expect(() => buyStock(stationery, 'water', 1)).toThrow(RangeError);
    const result = buyStock(stationery, 'gel-pen', 1);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.cash).toBe(99);
      expect(result.state.inventory['gel-pen']).toBe(1);
      expect(result.state.inventory.water).toBe(0);
    }
  });

  it('小票未确认或已结束时锁定；锁定状态不修改任何内容', () => {
    const settled = settleDay(createGame('drinks', 8));
    const snapshot = structuredClone(settled);
    const locked = buyStock(settled, 'water', 1);
    expect(locked).toEqual({ ok: false, reason: 'locked', state: settled });
    expect(locked.state).toBe(settled);
    expect(settled).toEqual(snapshot);
    expect(buyStock(settled, 'water', 0)).toEqual({ ok: false, reason: 'locked', state: settled });

    const activeAgain = acknowledgeReceipt(settled);
    expect(buyStock(activeAgain, 'water', 1).ok).toBe(true);

    let finalState = createGame('drinks', 0);
    for (let day = 1; day <= TOTAL_DAYS; day += 1) {
      finalState = acknowledgeReceipt(settleDay(finalState));
    }
    expect(finalState.status).toBe('finished');
    expect(finalState.pendingReceipt).toBeNull();
    expect(buyStock(finalState, 'water', 1)).toEqual({
      ok: false,
      reason: 'locked',
      state: finalState,
    });
  });

  it('库存价值按进价计，采购只改变资产结构不改变总资产', () => {
    let state = createGame('drinks', 0);
    expect(getInventoryValue(state)).toBe(0);
    expect(getTotalAssets(state)).toBe(100);

    state = mustBuy(state, 'water', 10);
    state = mustBuy(state, 'lemon-tea', 2);
    expect(state.cash).toBe(100 - 20 - 6);
    expect(getInventoryValue(state)).toBe(10 * 2 + 2 * 3);
    expect(getInventoryValue(state)).toBe(26);
    expect(getTotalAssets(state)).toBe(74 + 26);
    expect(getTotalAssets(state)).toBe(100);
  });
});

describe('事件、需求预测与定价效应', () => {
  it('当前事件与倍率严格按 day、eventOrder 和当前店铺取值', () => {
    for (const store of STORES) {
      let state = createGame(store.id, 8);
      for (let day = 1; day <= TOTAL_DAYS; day += 1) {
        const event = getCurrentEvent(state);
        expect(event.id).toBe(state.eventOrder[day - 1]);
        expect(getEventMultiplier(state)).toBe(event.impacts[store.id]);
        if (day < TOTAL_DAYS) {
          state = acknowledgeReceipt(settleDay(state));
        }
      }
      expect(createGame(store.id, 8).eventOrder[0]).toBe('sports-meet');
      expect(getEventMultiplier(createGame(store.id, 8))).toBe(
        getEvent('sports-meet').impacts[store.id],
      );
    }
  });

  it('预测只在最终四舍五入：7×1.5=10.5→11，而 10.5×0.9=9.45→9', () => {
    const state = createGame('drinks', 8);
    expect(getCurrentEvent(state).id).toBe('sports-meet');
    const forecast = getDemandForecast(state, 'box-milk');
    expect(forecast.priceFactor).toBe(1);
    expect(forecast.expectedDemand).toBe(11);
    expect(forecast.minDemand).toBe(9);
    expect(forecast.maxDemand).toBe(12);
    // 若错误地先取整成11再乘0.9，会得到10；冻结规则要求只对最终值取整。
    expect(Math.round(11 * 0.9)).toBe(10);
    expect(forecast.minDemand).not.toBe(10);
  });

  it('预测按当前售价和当前事件倍率逐项计算，不受库存及历史记录影响', () => {
    const state = createGame('drinks', 0);
    expect(getCurrentEvent(state).id).toBe('heatwave');
    const water = getProduct('water');
    const heatForecast = getDemandForecast(state, 'water');
    expect(heatForecast.priceFactor).toBe(1);
    // 12×1×1.6=19.2→19；×0.9=17.28→17；×1.1=21.12→21。
    expect(heatForecast).toEqual({
      priceFactor: 1,
      expectedDemand: 19,
      minDemand: 17,
      maxDemand: 21,
    });

    const stocked = mustBuy(state, 'water', 18);
    expect(getDemandForecast(stocked, 'water')).toEqual(heatForecast);

    const raised = updatePrice(state, 'water', 5);
    const factor = computePriceFactor(water, 5);
    const raisedForecast = getDemandForecast(raised, 'water');
    expect(raisedForecast.priceFactor).toBe(factor);
    expect(raisedForecast.expectedDemand).toBe(roundDemand(12 * factor * 1.6));
    expect(raisedForecast.minDemand).toBe(roundDemand(12 * factor * 1.6 * 0.9));
    expect(raisedForecast.maxDemand).toBe(roundDemand(12 * factor * 1.6 * 1.1));
    expect(raisedForecast.expectedDemand).toBeLessThan(heatForecast.expectedDemand);
    // 预测从不与库存取小。
    expect(getDemandForecast(stocked, 'water').maxDemand).toBeGreaterThan(stocked.inventory.water);
  });

  it('预测不接受非当前店铺商品', () => {
    const state = createGame('drinks', 0);
    expect(() => getDemandForecast(state, 'gel-pen')).toThrow(RangeError);
    expect(() => getDemandForecast(state, 'unknown' as ProductId)).toThrow(RangeError);
  });

  it('同售价同 seed、事件倍率大于1时各商品需求不低于无事件需求，小于1时不高于；总需求严格同向', () => {
    for (const event of EVENTS) {
      const seed = findSeedForFirstEvent(event.id);
      for (const store of STORES) {
        const start = createGame(store.id, seed);
        expect(start.eventOrder[0]).toBe(event.id);
        const multiplier = event.impacts[store.id];
        const settled = settleDay(start);
        const record = settled.records[0]!;
        expect(record.eventId).toBe(event.id);
        expect(record.eventMultiplier).toBe(multiplier);
        expect(record.lines.every((line) => line.sold === 0)).toBe(true);
        expect(record.lines.every((line) => line.stockout)).toBe(true);

        const totalNoEvent = record.lines.reduce((sum, line) => sum + line.noEventDemand, 0);
        const totalActual = record.lines.reduce((sum, line) => sum + line.demand, 0);
        for (const line of record.lines) {
          const product = getProduct(line.productId);
          expect(line.price).toBe(product.suggestedPrice);
          expect(line.priceFactor).toBe(1);
          expect(line.noisePercent).toBeGreaterThanOrEqual(90);
          expect(line.noisePercent).toBeLessThanOrEqual(110);
          expect(line.noEventDemand).toBe(
            roundDemand(product.baseDemand * line.priceFactor * (line.noisePercent / 100)),
          );
          expect(line.demand).toBe(
            roundDemand(
              product.baseDemand *
                line.priceFactor *
                multiplier *
                (line.noisePercent / 100),
            ),
          );
          if (multiplier > 1) {
            expect(line.demand).toBeGreaterThanOrEqual(line.noEventDemand);
          } else {
            expect(line.demand).toBeLessThanOrEqual(line.noEventDemand);
          }
        }
        if (multiplier > 1) {
          expect(totalActual).toBeGreaterThan(totalNoEvent);
        } else {
          expect(totalActual).toBeLessThan(totalNoEvent);
        }
      }
    }
  });

  it('同一 seed、同一事件、同一噪声下，提高矿泉水售价会压低需求', () => {
    const base = createGame('drinks', 8);
    const cheap = updatePrice(base, 'water', 2);
    const expensive = updatePrice(base, 'water', 8);

    const cheapWater = settleDay(cheap).records[0]!.lines.find((line) => line.productId === 'water')!;
    const normalWater = settleDay(base).records[0]!.lines.find((line) => line.productId === 'water')!;
    const expensiveWater = settleDay(expensive).records[0]!.lines.find((line) => line.productId === 'water')!;

    expect(cheapWater.noisePercent).toBe(normalWater.noisePercent);
    expect(expensiveWater.noisePercent).toBe(normalWater.noisePercent);
    expect(cheapWater.noisePercent).toBe(94);
    expect(cheapWater.price).toBe(2);
    expect(normalWater.price).toBe(3);
    expect(expensiveWater.price).toBe(8);
    expect(cheapWater.priceFactor).toBeGreaterThan(normalWater.priceFactor);
    expect(normalWater.priceFactor).toBeGreaterThan(expensiveWater.priceFactor);
    expect(normalWater.demand).toBe(17);
    expect(expensiveWater.demand).toBe(3);
    expect(expensiveWater.demand).toBeLessThan(normalWater.demand);
    expect(normalWater.demand).toBeLessThan(cheapWater.demand);
    expect(expensiveWater.unitMargin).toBe(6);
    expect(expensiveWater.unitMargin).toBeGreaterThan(normalWater.unitMargin);
  });
});

describe('settleDay：逐日结算、库存约束与结转', () => {
  it('冰冻案例完整核对：花光100元进货，出现超卖保护、剩余库存和跨日结转', () => {
    // drinks 的 seed=8 第1天为运动会：饮品店倍率 ×1.5，三商品噪声分别为94%、107%、109%。
    let state = createGame('drinks', 8);
    state = mustBuy(state, 'water', 18); // 36元
    state = mustBuy(state, 'lemon-tea', 12); // 36元
    state = mustBuy(state, 'box-milk', 7); // 28元
    expect(state.cash).toBe(0);
    expect(state.inventory).toEqual({
      ...zeroProductNumbers(),
      water: 18,
      'lemon-tea': 12,
      'box-milk': 7,
    });
    expect(state.purchasedToday.water).toBe(18);
    expect(getInventoryValue(state)).toBe(100);
    expect(getTotalAssets(state)).toBe(100);

    const original = structuredClone(state);
    const settled = settleDay(state);
    expect(state).toEqual(original);

    expect(settled.records).toHaveLength(1);
    const record = settled.records[0]!;
    expect(record.day).toBe(1);
    expect(record.eventId).toBe('sports-meet');
    expect(record.eventMultiplier).toBe(1.5);
    expect(record.openingCash).toBe(100);
    expect(record.purchaseSpend).toBe(100);
    expect(record.totalRevenue).toBe(153);
    expect(record.totalCogs).toBe(98);
    expect(record.profit).toBe(55);
    expect(record.closingCash).toBe(153);
    expect(record.inventoryValue).toBe(2);
    expect(record.totalAssets).toBe(155);

    expect(record.lines).toHaveLength(3);
    expect(record.lines.map((line) => line.productId)).toEqual(['water', 'lemon-tea', 'box-milk']);
    const [waterLine, teaLine, milkLine] = record.lines as [
      DayProductLine,
      DayProductLine,
      DayProductLine,
    ];

    expect(record.lines).toEqual([
      {
        productId: 'water',
        name: '矿泉水',
        cost: 2,
        suggestedPrice: 3,
        price: 3,
        unitMargin: 1,
        openingStock: 0,
        purchasedQty: 18,
        stockBeforeSale: 18,
        priceFactor: 1,
        noisePercent: 94,
        noEventDemand: 11,
        demand: 17,
        sold: 17,
        leftover: 1,
        revenue: 51,
        cogs: 34,
        grossProfit: 17,
        stockout: false,
      },
      {
        productId: 'lemon-tea',
        name: '柠檬茶',
        cost: 3,
        suggestedPrice: 5,
        price: 5,
        unitMargin: 2,
        openingStock: 0,
        purchasedQty: 12,
        stockBeforeSale: 12,
        priceFactor: 1,
        noisePercent: 107,
        noEventDemand: 10,
        demand: 14,
        sold: 12,
        leftover: 0,
        revenue: 60,
        cogs: 36,
        grossProfit: 24,
        stockout: true,
      },
      {
        productId: 'box-milk',
        name: '盒装牛奶',
        cost: 4,
        suggestedPrice: 6,
        price: 6,
        unitMargin: 2,
        openingStock: 0,
        purchasedQty: 7,
        stockBeforeSale: 7,
        priceFactor: 1,
        noisePercent: 109,
        noEventDemand: 8,
        demand: 11,
        sold: 7,
        leftover: 0,
        revenue: 42,
        cogs: 28,
        grossProfit: 14,
        stockout: true,
      },
    ]);
    expect(milkLine.demand).toBeGreaterThan(milkLine.stockBeforeSale);
    expect(waterLine.leftover).toBe(1);
    expect(teaLine.sold).toBeLessThan(teaLine.demand);

    expect(settled.status).toBe('playing');
    expect(settled.day).toBe(2);
    expect(settled.cash).toBe(153);
    expect(settled.pendingReceipt).toBe(1);
    expect(settled.inventory).toEqual({
      ...zeroProductNumbers(),
      water: 1,
      'lemon-tea': 0,
      'box-milk': 0,
    });
    expect(settled.purchasedToday).toEqual(zeroProductNumbers());
    expect(settled.eventOrder).toEqual(state.eventOrder);
    expect(getInventoryValue(settled)).toBe(2);
    expect(getTotalAssets(settled)).toBe(155);

    expect(getSummary(settled)).toEqual({
      initialCash: 100,
      totalRevenue: 153,
      totalCogs: 98,
      totalProfit: 55,
      endingCash: 153,
      endingInventoryValue: 2,
      endingAssets: 155,
    });
    expect(getSummary(settled).endingAssets - getSummary(settled).initialCash).toBe(
      getSummary(settled).totalProfit,
    );
  });

  it('未售库存带入次日：openingStock 是昨日剩余，stockBeforeSale 再加今日新进', () => {
    let state = createGame('drinks', 8);
    state = mustBuy(state, 'water', 18);
    state = mustBuy(state, 'lemon-tea', 12);
    state = mustBuy(state, 'box-milk', 7);
    state = acknowledgeReceipt(settleDay(state));
    expect(state.day).toBe(2);
    expect(state.inventory.water).toBe(1);
    expect(state.cash).toBe(153);

    // 第2天：昨日剩1瓶 + 今日新进2瓶 = 3瓶。新进只记2瓶，不混入 openingStock。
    state = mustBuy(state, 'water', 2);
    expect(state.inventory.water).toBe(3);
    expect(state.purchasedToday.water).toBe(2);
    expect(state.cash).toBe(149);
    const settled = settleDay(state);
    const record = settled.records[1]!;
    expect(record.day).toBe(2);
    expect(record.openingCash).toBe(153);
    expect(record.purchaseSpend).toBe(4);
    const waterLine = record.lines.find((line) => line.productId === 'water')!;
    expect(waterLine.openingStock).toBe(1);
    expect(waterLine.purchasedQty).toBe(2);
    expect(waterLine.stockBeforeSale).toBe(3);
    expect(waterLine.sold).toBe(Math.min(waterLine.demand, 3));
    expect(waterLine.leftover).toBe(3 - waterLine.sold);
    expect(settled.inventory.water).toBe(waterLine.leftover);
    expect(settled.records[0]).toEqual(state.records[0]);
  });

  it('允许零库存营业：销量/收支为0，但正需求的商品标记 stockout', () => {
    const state = createGame('drinks', 0);
    const settled = settleDay(state);
    const record = settled.records[0]!;
    expect(record.purchaseSpend).toBe(0);
    expect(record.totalRevenue).toBe(0);
    expect(record.totalCogs).toBe(0);
    expect(record.profit).toBe(0);
    expect(record.closingCash).toBe(100);
    expect(record.inventoryValue).toBe(0);
    expect(record.totalAssets).toBe(100);
    for (const line of record.lines) {
      expect(line.sold).toBe(0);
      expect(line.revenue).toBe(0);
      expect(line.cogs).toBe(0);
      expect(line.grossProfit).toBe(0);
      expect(line.leftover).toBe(0);
      expect(line.demand).toBeGreaterThan(0);
      expect(line.stockout).toBe(true);
    }
    expect(settled.cash).toBe(100);
    expect(settled.day).toBe(2);
    expect(settled.status).toBe('playing');
    expect(settled.pendingReceipt).toBe(1);
  });

  it('acknowledgeReceipt 只清除 pendingReceipt；幂等且不修改入参', () => {
    const fresh = createGame('drinks', 0);
    expect(acknowledgeReceipt(fresh)).toBe(fresh);

    const settled = settleDay(fresh);
    const snapshot = structuredClone(settled);
    const acknowledged = acknowledgeReceipt(settled);
    expect(acknowledged).not.toBe(settled);
    expect(settled).toEqual(snapshot);
    expect(settled.pendingReceipt).toBe(1);
    expect(acknowledged).toEqual({ ...settled, pendingReceipt: null });
    expect(acknowledged.records).toBe(settled.records);
    expect(acknowledgeReceipt(acknowledged)).toBe(acknowledged);
    expect(acknowledged).toEqual({ ...settled, pendingReceipt: null });
  });

  it('未收下小票不能重复结算；收下后第2天可继续结算；第7天后永远不能再结算', () => {
    const first = settleDay(createGame('drinks', 8));
    expect(() => settleDay(first)).toThrow();
    const second = settleDay(acknowledgeReceipt(first));
    expect(second.records).toHaveLength(2);
    expect(second.records[0]).toEqual(first.records[0]);
    expect(second.pendingReceipt).toBe(2);

    let state = createGame('stationery', 0);
    for (let day = 1; day <= TOTAL_DAYS; day += 1) {
      state = settleDay(state);
      expect(state.pendingReceipt).toBe(day);
      if (day < TOTAL_DAYS) {
        expect(state.status).toBe('playing');
        expect(() => settleDay(state)).toThrow();
        state = acknowledgeReceipt(state);
      }
    }
    expect(state.status).toBe('finished');
    expect(state.day).toBe(TOTAL_DAYS);
    expect(() => settleDay(state)).toThrow();
    const acknowledged = acknowledgeReceipt(state);
    expect(acknowledged.pendingReceipt).toBeNull();
    expect(acknowledged.status).toBe('finished');
    expect(() => settleDay(acknowledged)).toThrow();
    expect(acknowledged.records).toHaveLength(7);
  });
});

describe('完整 7 天流程：充足库存、结转、期末总结与不可变', () => {
  it.each([
    ['drinks', 1],
    ['stationery', 0],
    ['convenience', 0],
  ] as const)('%s / seed=%i：用预测上界补货可 7 天全程有货且每天有成交', (storeId, seed) => {
    const finalState = playStockedWeek(storeId, seed);
    expect(finalState.records).toHaveLength(7);
    expect(finalState.records.map((record) => record.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(finalState.records.map((record) => record.eventId)).toEqual(finalState.eventOrder);

    const totalRevenue = finalState.records.reduce((sum, record) => sum + record.totalRevenue, 0);
    const totalCogs = finalState.records.reduce((sum, record) => sum + record.totalCogs, 0);
    const totalProfit = finalState.records.reduce((sum, record) => sum + record.profit, 0);
    const totalPurchases = finalState.records.reduce((sum, record) => sum + record.purchaseSpend, 0);
    const finalInventoryValue = getInventoryValue(finalState);

    expect(finalState.records.every((record) => record.totalRevenue > 0)).toBe(true);
    expect(finalState.records.every((record) => record.profit > 0)).toBe(true);
    expect(finalState.cash).toBe(finalState.records[6]!.closingCash);
    expect(finalInventoryValue).toBe(finalState.records[6]!.inventoryValue);
    expect(totalProfit).toBe(totalRevenue - totalCogs);
    // 期初库存为0：采购成本 = 已售成本 + 期末库存进价估值。
    expect(totalPurchases).toBe(totalCogs + finalInventoryValue);
    expect(finalState.cash).toBe(INITIAL_CASH - totalPurchases + totalRevenue);
    expect(getTotalAssets(finalState)).toBe(finalState.cash + finalInventoryValue);
    expect(getTotalAssets(finalState) - INITIAL_CASH).toBe(totalProfit);

    const summary = getSummary(finalState);
    expect(summary).toEqual({
      initialCash: 100,
      totalRevenue,
      totalCogs,
      totalProfit,
      endingCash: finalState.cash,
      endingInventoryValue: finalInventoryValue,
      endingAssets: finalState.cash + finalInventoryValue,
    });
    expect(summary.totalProfit).toBe(summary.totalRevenue - summary.totalCogs);
    expect(summary.endingAssets - summary.initialCash).toBe(summary.totalProfit);
    expect(getTotalAssets(finalState)).toBe(summary.endingAssets);
    expect(summary.totalProfit).toBeGreaterThan(0);

    // 结束后状态：x天不可继续，也不可再买或改价。
    expect(finalState.status).toBe('finished');
    expect(finalState.day).toBe(7);
    expect(finalState.pendingReceipt).toBeNull();
    expect(() => settleDay(finalState)).toThrow();
    expect(() => updatePrice(finalState, getStore(storeId).products[0]!.id, 2)).toThrow();
    expect(buyStock(finalState, getStore(storeId).products[0]!.id, 1)).toEqual({
      ok: false,
      reason: 'locked',
      state: finalState,
    });
  });

  it('同一初始 seed 同流程每步结果深相等，重复运行不残留任何共享状态', () => {
    const first = playStockedWeek('stationery', 0);
    const second = playStockedWeek('stationery', 0);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
    expect(JSON.parse(JSON.stringify(first))).toEqual(second);
  });

  it('中途 JSON 序列化再继续，与未中断运行以及重新运行的结果完全一致', () => {
    const uninterrupted = playStockedWeek('stationery', 0, false);
    const viaJson = playStockedWeek('stationery', 0, true);
    const replayed = playStockedWeek('stationery', 0, false);
    expect(viaJson).toEqual(uninterrupted);
    expect(replayed).toEqual(uninterrupted);
    expect(JSON.parse(JSON.stringify(viaJson))).toEqual(uninterrupted);
    expect(getSummary(viaJson)).toEqual(getSummary(uninterrupted));

    // 已序列化的最终状态仍能安全读取预测/事件且不再可变。
    expect(getCurrentEvent(viaJson).id).toBe(viaJson.eventOrder[6]);
    expect(() => settleDay(viaJson)).toThrow();
  });
});
