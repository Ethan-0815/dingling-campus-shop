/** 离线模拟。策略只能看到商品目录、当日事件和库存，不能读取未来事件与当天真实随机因子。 */
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const count = Number(process.argv[2] ?? 10000);
assert.ok(Number.isSafeInteger(count) && count > 0 && count <= 100000);
const server = await createServer({
  logLevel: 'error', server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
});
try {
  const g = await server.ssrLoadModule('/src/game/index.ts');
  const sum = values => values.reduce((a,b) => a + b, 0);
  const mean = values => sum(values) / values.length;
  const fmt = x => Number(x.toFixed(3));
  const range = Array.from({length:99}, (_, i) => i+1);
  const noise = Array.from({length:21}, (_, i) => (90+i)/100);
  const stats = values => {
    const sorted = values.slice().sort((a,b) => a-b);
    const q = p => sorted[Math.floor(p * (sorted.length - 1))];
    return { mean: fmt(mean(values)), min:q(0), p05:q(.05), median:q(.5), p95:q(.95), max:q(1),
      losses:values.filter(x=>x<0).length, zero:values.filter(x=>x===0).length };
  };

  // 以充足库存为假设，对 1..99 元逐一计算 21 档等权期望毛利，按价格从低到高打破平局。
  function best(product, multipliers) {
    let bestPrice = 0, bestGain = -Infinity;
    for (const price of range) {
      const factor = g.computePriceFactor(product, price);
      const gain = sum(multipliers.map(m => sum(noise.map(n =>
        Math.round(product.baseDemand * factor * m * n) * (price - product.cost)))));
      if (gain > bestGain) {
        bestPrice = price;
        bestGain = gain;
      }
    }
    return { price:bestPrice, expected:bestGain / (21 * multipliers.length) };
  }

  const output = { seeds:[0,count-1], stores:{} };
  for (const store of g.STORES) {
    const items = store.products;
    const multipliers = g.EVENTS.map(e => e.impacts[store.id]);
    const fixed = items.map(p => best(p, multipliers));
    const eventPlans = Object.fromEntries(g.EVENTS.map(e => [
      e.id, items.map(p => best(p, [e.impacts[store.id]])),
    ]));
    const targets = items.map((p,i) => Math.round(p.baseDemand * g.computePriceFactor(p, fixed[i].price) * mean(multipliers)));
    // 固定货架只用目录和全事件表预先算一次最高备货量。
    const peak = (p,price) => Math.round(p.baseDemand * g.computePriceFactor(p,price) * Math.max(...multipliers) * 1.1);
    const peakTargets = items.map((p,i) => peak(p,fixed[i].price));
    const doubleTargets = items.map(p => peak(p,p.cost*2));
    const cost = targets => sum(items.map((p,i)=>p.cost*targets[i]));
    // 其余策略每天补到公开预测上界。现金不足时遵循商品目录顺序。
    const plans = {
      discount: items.map(p => Math.max(1,p.suggestedPrice-1)),
      suggested: items.map(p => p.suggestedPrice),
      plus1: items.map(p => p.suggestedPrice+1),
      doubleCost: items.map(p => p.cost*2),
      formula: items.map(p => Math.round(p.cost*2.25)),
      fixed: fixed.map(v=>v.price),
      flatStock: fixed.map(v=>v.price),
      fixedShelf: fixed.map(v=>v.price),
      doubleShelf: items.map(p => p.cost*2),
      blind10: items.map(p => p.cost*2),
      adaptive: null,
      maxPrice: items.map(()=>99),
      floorPrice: items.map(()=>1),
    };
    const results = {};
    const profits = {};
    const fixedCost = items.reduce((v,p,i)=>v+targets[i]*p.cost,0);
    for (const [name, prices] of Object.entries(plans)) {
      const scores = [];
      let limited = 0, noSales = 0, inventory = 0, missedDays = 0;
      for (let seed=0; seed<count; seed++) {
        let state = g.createGame(store.id,seed);
        let constrained = false;
        for (let day=1; day<=7; day++) {
          const today = g.getCurrentEvent(state).id;
          // 每天只用当日公开信息，预先求出的表中按事件 ID 查价。
          for (const [i,p] of items.entries()) {
            const price = prices ? prices[i] : eventPlans[today][i].price;
            if (state.prices[p.id] !== price) state = g.updatePrice(state,p.id,price);
            const target = name === 'fixedShelf' ? peakTargets[i] : name === 'doubleShelf' ? doubleTargets[i] :
              name === 'blind10' ? 10 : name === 'flatStock' ? targets[i] :
              g.getDemandForecast(state,p.id).maxDemand;
            const want = Math.max(0,target - state.inventory[p.id]);
            const qty = Math.min(want, Math.floor(state.cash/p.cost));
            if (want > qty) constrained = true;
            if (qty > 0) {
              const buy = g.buyStock(state,p.id,qty);
              assert.ok(buy.ok);
              state = buy.state;
            }
          }
          state = g.acknowledgeReceipt(g.settleDay(state));
          const r = state.records.at(-1);
          assert.equal(r.closingCash, r.openingCash-r.purchaseSpend+r.totalRevenue);
          assert.ok(r.closingCash >= 0);
          if (r.lines.some(l=>l.stockout)) missedDays++;
          if (!r.totalRevenue) noSales++;
        }
        const s = g.getSummary(state);
        assert.equal(s.totalProfit,s.endingAssets-100);
        assert.equal(s.totalProfit,s.totalRevenue-s.totalCogs);
        assert.equal(state.status,'finished');
        scores.push(s.totalProfit);
        inventory += s.endingInventoryValue;
        limited += Number(constrained);
      }
      profits[name] = scores;
      results[name] = { prices, ...stats(scores), cashLimitedGames:limited, stockoutDays:missedDays, zeroRevenueDays:noSales,
        avgInventory:fmt(inventory/count) };
    }
    const paired = {};
    for (const [name,scores] of Object.entries(profits)) {
      const delta = scores.map((v,i)=>profits.adaptive[i]-v);
      paired[name] = { ...stats(delta), wins:delta.filter(x=>x>0).length };
    }
    output.stores[store.id] = {
      products:items.map(p=>p.id),targets,fixedCost,peakTargets,peakCost:cost(peakTargets),
      doubleTargets,doubleCost:cost(doubleTargets),
      expectedUnconstrainedFixed:fmt(7*sum(fixed.map(x=>x.expected))),
      expectedUnconstrainedAdaptive:fmt(7*mean(Object.values(eventPlans).map(row=>sum(row.map(x=>x.expected))))),
      eventPrices:Object.fromEntries(Object.entries(eventPlans).map(([id,row])=>[id,row.map(x=>x.price)])),
      eventStockCost:Object.fromEntries(g.EVENTS.map(e=>[e.id,cost(items.map((p,i)=>
        Math.round(p.baseDemand*g.computePriceFactor(p,eventPlans[e.id][i].price)*e.impacts[store.id]*1.1)))])),
      results, adaptiveMinusStrategy:paired,
    };
  }
  console.log(JSON.stringify(output, null, 2));
} finally {
  await server.close();
}
