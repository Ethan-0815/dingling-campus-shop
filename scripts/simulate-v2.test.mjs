import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from './simulate-v2.mjs';

test('固定价对照在当天目标为零时也保持固定价，以免旧货改价污染比较', async () => {
  const g = await sim.loadRules();
  for (const store of g.STORES) {
    const plans = sim.planTable(g, store, 'standard');
    for (const product of store.products) {
      const prices = Object.values(plans).map(
        (plan) => plan.fixed.find((p) => p.id === product.id).price,
      );
      assert.equal(new Set(prices).size, 1, product.id);
    }
  }
});

test('配对利润必须按相同种子，破产负数亦计入分布', async () => {
  assert.deepEqual(sim.distribution([-1, 4, 1, 5, 3]), { p05: -1, median: 3, p95: 5, mean: 2.4 });
  assert.deepEqual(sim.compare([1, -3, 1, 8], [2, -3, -8, 0]), { meanGain: 4, winRate: 50 });
  assert.throws(() => sim.compare([1], [1, 2]));
});
test('逐日核对现金、净资产与库存，任一被篡改就停止', async () => {
  const g = await sim.loadRules();
  const start = g.createGame('books', 2);
  const day = g.settleDay(g.buyStock(start, 'comic', 2).state);
  sim.audit(start, day);
  for (const change of [
    { cash: day.cash + 1 },
    { inventory: { ...day.inventory, comic: 20 } },
    { totals: { ...day.totals, totalProfit: 0 } },
  ]) {
    assert.throws(() => sim.audit(start, { ...day, ...change }));
  }
});
