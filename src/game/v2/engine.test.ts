import { it, expect } from 'vitest';
import * as v2 from './index';
import type { GameState, ProductId, EventId } from './index';
const {
  createGame,
  getRules,
  STORES,
  getStore,
  getDemandForecast,
  settleDay,
  buyStock,
  acknowledgeReceipt,
  updatePrice,
  toggleClearance,
  getClearanceQuantity,
  getClearancePrice,
  getUsedCapacity,
  getMaxPurchase,
  getDebt,
  getSummary,
  endGame,
  getCurrentEvent,
} = v2;

function buy(s: GameState, id: ProductId, n: number, credit = false) {
  const result = buyStock(s, id, n, credit);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}
function close(s: GameState) {
  return acknowledgeReceipt(settleDay(s));
}
function event(s: GameState, id: EventId) {
  const copy = structuredClone(s);
  copy.eventOrder[(s.day - 1) % 7] = id;
  return copy;
}

it('精准备货和开门红可同日达成，只有正利润刷新纪录才再次盖章', () => {
  let s = createGame('drinks', 18, 14, 'easy');
  const exact = [11, 8, 7, 7, 5];
  for (const [i, p] of getStore('drinks').products.entries()) s = buy(s, p.id, exact[i]);
  const receipt = settleDay(s).pendingReceipt!;
  expect(receipt.achievements).toEqual(['precise-order', 'opening-day']);
  const later = { ...s, day: 2, eventOrder: [s.eventOrder[0], s.eventOrder[0]] };
  const profit = settleDay(later).pendingReceipt!.profit;
  expect(profit).toBeGreaterThan(0);
  expect(settleDay({ ...later, bestProfit: profit }).pendingReceipt!.achievements).not.toContain(
    'record-profit',
  );
  expect(settleDay({ ...later, bestProfit: profit - 1 }).pendingReceipt!.achievements).toContain(
    'record-profit',
  );
});

it('连续七天有易腐货且无损耗只首次授奖，期间空仓就重新计天', () => {
  let s = { ...createGame('convenience', 6, 30), cash: 1e6 };
  for (let i = 1; i <= 16; i++) {
    const pending = settleDay(i === 8 ? s : buy(updatePrice(s, 'bread', 1), 'bread', 1));
    expect(pending.noSpoilageDays).toBe(i < 8 ? i : i - 8);
    expect(pending.pendingReceipt!.achievements.includes('no-spoilage')).toBe(i === 7);
    s = acknowledgeReceipt(pending);
  }
});

it('允许低于成本的七折销售，精确到角，多笔赊购额度用尽后不再借款', () => {
  const small = toggleClearance(
    buy(updatePrice(createGame('convenience', 5), 'bread', 1), 'bread', 1),
    'bread',
  );
  expect(settleDay(small).pendingReceipt!.lines[0]).toMatchObject({
    revenue: 7,
    cogs: 30,
    grossProfit: -23,
  });
  const rescued = close({ ...createGame('drinks', 2), cash: 0 });
  const used = buy(buy(rescued, 'water', 31, true), 'cola', 1, true);
  expect(used.creditRemaining).toBe(0);
  expect(buyStock(used, 'water', 1, true).state).toBe(used);
});

it('五店能备齐五品，超仓或余额不足不拆单，库存按成本记账', () => {
  for (const store of STORES) {
    let s = createGame(store.id, 45);
    for (const p of store.products) s = buy(s, p.id, 1);
    expect(v2.getTotalAssets(s)).toBe(s.initialCash);
    expect(getUsedCapacity(s)).toBe(store.products.reduce((n, p) => n + p.space, 0));
  }
  const empty = createGame('drinks', 1);
  const n = getStore('drinks').capacity;
  expect(getMaxPurchase(empty, 'water')).toBe(n);
  const full = buy(empty, 'water', n);
  expect(buyStock(full, 'water', 1)).toEqual({
    ok: false,
    state: full,
    reason: 'insufficient-capacity',
    maxQuantity: 0,
  });
  expect(buyStock({ ...empty, cash: 39 }, 'water', 2)).toMatchObject({
    ok: false,
    reason: 'insufficient-cash',
    maxQuantity: 1,
  });
  for (const bad of [0, -1, 1.5, NaN, Infinity])
    expect(buyStock(empty, 'water', bad).state).toBe(empty);
  expect(() => buy(empty, 'apple', 1)).toThrow();
  expect(empty.inventory.water).toBe(0);
});

it('超过最高价拒买，考试周教辅书涨价而漫画降价，提价不增客流', () => {
  const s = event(createGame('drinks', 23), 'sports-meet');
  const milk = settleDay(updatePrice(s, 'box-milk', 30)).pendingReceipt!.lines[2];
  expect(milk.demand).toBe(0);
  for (const invalid of [0, 100, 1.5]) expect(() => updatePrice(s, 'water', invalid)).toThrow();
  const books = event(createGame('books', 99), 'finals-week');
  expect(getDemandForecast(books, 'textbook').marketPrice).toBeGreaterThan(12);
  expect(getDemandForecast(books, 'comic').marketPrice).toBeLessThan(8);
  let prev = Infinity;
  for (let price = 1; price <= 99; price++) {
    const q = getDemandForecast(books, 'comic', price).expectedDemand;
    expect(q).toBeLessThanOrEqual(prev);
    prev = q;
  }
});

it('概率取整包含小数进位，且不暴露波动，重算不重抽', () => {
  const example = event(createGame('drinks', 0), 'sports-meet');
  const price = Array.from({ length: 25 }, (_, i) => i + 1).find((p) => {
    const d = getDemandForecast(example, 'box-milk', p).expectedDemand;
    return d > 0 && d < 1;
  })!;
  const s = updatePrice(example, 'box-milk', price);
  const forecast = getDemandForecast(s, 'box-milk');
  expect(forecast.minDemand).toBe(0);
  expect(forecast.maxDemand).toBeGreaterThanOrEqual(1);
  let sum = 0;
  for (let seed = 0; seed < 1000; seed++) {
    const state = { ...s, seed };
    const demand = settleDay(state).pendingReceipt!.lines[2].demand;
    sum += demand;
    expect(demand).toBeLessThanOrEqual(forecast.maxDemand);
  }
  expect(sum / 1000).toBeCloseTo(forecast.expectedDemand, 1);
  expect(settleDay(s)).toEqual(settleDay(s));
});

it('到期日先售后损，清仓不叠加且售价联动，次日重置', () => {
  let s = buy(createGame('convenience', 4), 'bread', 2);
  expect(s.batches[0]).toMatchObject({ arrivedDay: 1, expiresDay: 2 });
  expect(getClearanceQuantity(s, 'bread')).toBe(2);
  expect(() => toggleClearance(s, 'chips')).toThrow();
  const marked = toggleClearance(s, 'bread');
  expect(getClearancePrice(marked, 'bread')).toBe(3.5);
  expect(getClearancePrice(updatePrice(marked, 'bread', 1), 'bread')).toBe(0.7);
  expect(toggleClearance(marked, 'bread')).toEqual(s);
  s = close(updatePrice(marked, 'bread', 99));
  expect(s.clearance.bread).toBe(false);
  expect(s.inventory.bread).toBe(2);
  s = buy(s, 'bread', 1);
  const next = settleDay(s);
  expect(next.pendingReceipt!.lines[0]).toMatchObject({
    openingStock: 2,
    purchasedQty: 1,
    sold: 0,
    spoiled: 2,
    leftover: 1,
  });
  expect(next.pendingReceipt!.spoilageCost).toBe(60);
  expect(next.batches).toEqual([s.batches[1]]);
  expect(getUsedCapacity(next)).toBe(1);
});

it('同品两价共享顾客，临期先售，未成交的折扣客不自动买新货', () => {
  let s = buy(createGame('drinks', 77, 7, 'easy'), 'box-milk', 2);
  s = close(updatePrice(s, 'box-milk', 99));
  s = buy(s, 'box-milk', 20);
  expect(getClearanceQuantity(s, 'box-milk')).toBe(2);
  s = updatePrice(event(s, 'finals-week'), 'box-milk', 6);
  const marked = toggleClearance(s, 'box-milk');
  const next = settleDay(marked);
  const line = next.pendingReceipt!.lines[2];
  expect(line.clearanceSold).toBe(2);
  expect(line.demand).toBeGreaterThan(2);
  expect(line.sold).toBe(line.demand);
  expect(line.revenue).toBe(84 + (line.sold - 2) * 60);
  expect(next.batches).toEqual([{ ...s.batches[1], quantity: 22 - line.sold }]);
  expect(line.demand).toBe(settleDay(s).pendingReceipt!.lines[2].demand);
  expect(line.noEventDemand).toBe(settleDay(s).pendingReceipt!.lines[2].noEventDemand);
});

it('零现金无债不自救，有欠款才免租，额度一次授权分笔使用，先还欠租', () => {
  const zero = { ...createGame('drinks', 41), cash: getRules('drinks').rent };
  const first = close(zero);
  expect(first.cash).toBe(0);
  expect(first.rescueDay).toBeNull();
  let s = close(first);
  expect(s.rescueDay).toBe(1);
  expect(s.debtRent).toBe(getRules('drinks').rent);
  const limit = s.creditLimit;
  expect(getMaxPurchase(s, 'water', true)).toBe(Math.floor(limit / 20));
  expect(buyStock(s, 'water', Math.floor(limit / 20) + 1, true).state).toBe(s);
  expect(s.creditUsed).toBe(false);
  s = buy(buy(s, 'water', 1, true), 'water', 2, true);
  expect(s.creditRemaining).toBe(limit - 60);
  expect(s.debtCredit).toBe(60);
  expect(s.cash).toBe(0);
  expect(getClearanceQuantity(s, 'water')).toBe(3);
  const next = settleDay(updatePrice(s, 'water', 1));
  expect(next.pendingReceipt).toMatchObject({
    creditSpend: 60,
    rentDue: 0,
    creditRepaid: 0,
    rentRepaid: 30,
  });
  expect(next.debtCredit).toBe(60);
  expect(next.rescueDay).toBe(2);
  expect(next.creditRemaining).toBe(0);
  expect(buyStock(acknowledgeReceipt(next), 'water', 1, true).ok).toBe(false);
});

it('自救最后一天先还债再判断破产，限时到期不续期', () => {
  const start = createGame('drinks', 2);
  const final = { ...start, day: 7, cash: 0 };
  expect(settleDay(final)).toMatchObject({
    status: 'finished',
    endReason: 'duration',
    debtRent: getRules('drinks').rent,
  });
  let s = close({ ...start, day: 4, cash: getRules('drinks').rent - 10 });
  s = close(close(s));
  expect(s.rescueDay).toBe(3);
  expect(settleDay(s)).toMatchObject({
    status: 'bankrupt',
    endReason: 'bankruptcy',
    pendingReceipt: { day: 7 },
  });
  const saved = settleDay(updatePrice(buy(s, 'water', 1, true), 'water', 3));
  expect(saved).toMatchObject({
    status: 'finished',
    endReason: 'duration',
    debtCredit: 0,
    debtRent: 0,
    cash: 0,
  });
  expect(saved.pendingReceipt!.achievements).toContain('comeback');
});

it('每周洗牌，跨周不重复，限时不多一天，无限主动结束保留采购', () => {
  for (const duration of [7, 14, 30, null] as const) {
    let s = { ...createGame('drinks', 4, duration), cash: 1e6 };
    const events: EventId[] = [];
    for (let i = 1; i <= (duration ?? 31); i++) {
      const id = getCurrentEvent(s).id;
      expect(id).not.toBe(events.at(-1));
      events.push(id);
      if (i % 7 === 0) expect(new Set(events.slice(-7)).size).toBe(7);
      const pending = settleDay(s);
      expect(() => settleDay(pending)).toThrow();
      expect(buyStock(pending, 'water', 1).ok).toBe(false);
      s = acknowledgeReceipt(pending);
      expect(acknowledgeReceipt(s)).toBe(s);
    }
    if (duration === null) {
      expect(s.day).toBe(32);
      s = buy(s, 'water', 1);
      expect(endGame(s)).toMatchObject({
        cash: s.cash,
        inventory: { water: 1 },
        endReason: 'voluntary',
        totals: { daysOperated: 31 },
      });
    } else {
      expect(s.day).toBe(duration);
      expect(s.status).toBe('finished');
      expect(() => endGame(s)).toThrow();
    }
  }
});

it('五店逐日核对现金、利润、欠款、库存与累计净资产', () => {
  for (const store of STORES) {
    let s = createGame(store.id, 312, 30);
    while (s.status === 'playing') {
      const opening = s;
      for (const { id } of store.products) {
        const n = Math.min(8, getMaxPurchase(s, id, s.rescueDay !== null));
        if (n > 0) s = buy(s, id, n, s.rescueDay !== null);
        if (getClearanceQuantity(s, id) > 0) s = toggleClearance(s, id);
      }
      const next = settleDay(s);
      const r = next.pendingReceipt!;
      expect(next.cash).toBe(
        opening.cash - r.purchaseSpend + r.totalRevenue - r.rentPaid - r.debtPayment,
      );
      expect(getDebt(next)).toBe(getDebt(opening) + r.newRentDebt + r.creditSpend - r.debtPayment);
      expect(r.profit).toBe(r.totalRevenue - r.totalCogs - r.spoilageCost - r.rentDue);
      for (const line of r.lines)
        expect(next.inventory[line.productId]).toBe(
          opening.inventory[line.productId] + line.purchasedQty - line.sold - line.spoiled,
        );
      expect(getSummary(next).netAssets).toBe(next.initialCash + next.totals.totalProfit);
      expect(Number.isSafeInteger(next.cash)).toBe(true);
      s = acknowledgeReceipt(next);
    }
  }
});
