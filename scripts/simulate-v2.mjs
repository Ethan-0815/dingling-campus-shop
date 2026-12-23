/** 直接打包运行游戏规则。预计算只用静态目录、公开校情、难度和预测，不读未来事件和实际随机值。 */
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const round = (x) => Number(x.toFixed(3));
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const rate = (a, b) => (b ? round((a * 100) / b) : null);
export function distribution(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const q = (p) => sorted[Math.ceil(sorted.length * p) - 1];
  return { p05: q(0.05), median: q(0.5), p95: q(0.95), mean: round(sum(values) / values.length) };
}
export function compare(adaptive, other) {
  assert.equal(adaptive.length, other.length);
  const gains = adaptive.map((v, i) => v - other[i]);
  return {
    meanGain: round(sum(gains) / gains.length),
    winRate: rate(gains.filter((x) => x > 0).length, gains.length),
  };
}

export function audit(before, after) {
  const r = after.pendingReceipt;
  if (
    after.cash < 0 ||
    !Number.isSafeInteger(after.cash) ||
    after.cash !==
      before.cash - r.purchaseSpend + r.totalRevenue - r.rentPaid - r.rentRepaid - r.creditRepaid ||
    r.debt !==
      before.debtRent + before.debtCredit + r.creditSpend + r.newRentDebt - r.debtPayment ||
    r.debt !== after.debtRent + after.debtCredit ||
    r.profit !== r.totalRevenue - r.totalCogs - r.spoilageCost - r.rentDue ||
    after.totals.totalProfit !== before.totals.totalProfit + r.profit
  )
    throw new Error('资金、债务或损益不符，第' + r.day + '天');
  let stock = 0;
  for (const l of r.lines) {
    const left = after.inventory[l.productId];
    if (left < 0 || left !== before.inventory[l.productId] + l.purchasedQty - l.sold - l.spoiled)
      throw new Error('库存不符 ' + l.productId);
    stock += left * l.cost * 10;
  }
  if (
    stock !== r.inventoryValue ||
    after.cash + stock - r.debt !== after.initialCash + after.totals.totalProfit
  )
    throw new Error('累计利润与净资产不符');
}

async function bundle() {
  const { build } = await import('vite');
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, minify: false, lib: { entry: 'src/game/v2/index.ts', formats: ['es'] } },
  });
  return 'data:text/javascript;base64,' + Buffer.from(output[0].output[0].code).toString('base64');
}
export async function loadRules() {
  return import(await bundle());
}

const strategies = [
  'suggested',
  'doubleShelf',
  'fixed',
  'adaptive',
  'clearance',
  'overstock',
  'mistake',
  'forceDebt',
  'overstockClear',
  'market',
];
export function planTable(g, store, difficulty) {
  const sample = g.createGame(store.id, 0, null, difficulty);
  const table = {};
  const prices = Array.from({ length: 99 }, (_, i) => i + 1);
  const maximize = (score) => prices.reduce((a, b) => (score(b) > score(a) ? b : a), 1);
  const spread = g.getRules(store.id, difficulty).noisePercent;
  // 每种商品逐个枚举仓位、售价。整数备货量 k 下，概率取整后的期望销量正好是 min(k, raw)。
  const choices = store.products.map((p) => {
    const options = g.EVENTS.map((e) => {
      const state = { ...sample, eventOrder: [e.id] };
      return prices.map((v) => g.getDemandForecast(state, p.id, v));
    });
    const fixed = maximize(
      (v) => sum(options.map((row) => row[v - 1].expectedDemand)) * (v - p.cost),
    );
    const shelf = Math.round(
      sum(options.map((row) => row[2 * p.cost - 1].expectedDemand)) / options.length,
    );
    return options.map((row) => {
      const choose = (price, target = Math.round(row[price - 1].expectedDemand)) => ({
        id: p.id,
        price,
        target,
        returnOnSpace: (price - p.cost) / p.space,
        expected: row[price - 1].expectedDemand,
      });
      const candidates = [];
      for (const price of prices) {
        const forecast = row[price - 1];
        if (price <= p.cost || forecast.maxDemand === 0) continue;
        for (
          let qty = 1;
          qty <= Math.min(forecast.maxDemand, Math.floor(store.capacity / p.space));
          qty++
        ) {
          let sold = 0;
          for (let noise = 100 - spread; noise <= 100 + spread; noise++)
            sold += Math.min(qty, (forecast.expectedDemand * noise) / 100);
          const score = (sold * (price - p.cost)) / (2 * spread + 1);
          candidates.push({ ...choose(price, qty), score, space: qty * p.space });
        }
      }
      return {
        suggested: choose(p.suggestedPrice),
        doubleShelf: choose(2 * p.cost, shelf),
        fixed: choose(fixed),
        candidates,
        market: choose(Math.max(p.cost + 1, Math.round(row[0].marketPrice))),
        empty: { ...choose(p.suggestedPrice, 0), space: 0, score: 0 },
        mistake: choose(99, p.baseDemand),
      };
    });
  });
  function allocate(i, kind, except) {
    let dp = Array.from({ length: store.capacity + 1 }, () => ({ score: 0, items: [] }));
    for (const product of choices) {
      if (product === except) continue;
      const entry = product[i];
      const empty = kind ? { ...entry.empty, price: entry[kind].price } : entry.empty;
      const options = [
        empty,
        ...entry.candidates.filter((p) => !kind || p.price === entry[kind].price),
      ];
      dp = dp.map((_, cap) => {
        let best = empty;
        let value = dp[cap].score;
        for (const option of options) {
          if (option.space > cap) continue;
          const score = option.score + dp[cap - option.space].score;
          if (score > value) {
            value = score;
            best = option;
          }
        }
        return { score: value, items: [...dp[cap - best.space].items, best] };
      });
    }
    return dp;
  }
  // 全事件固定价基线也要考虑仓容。逐品试换固定价，直到没有严格改进或达到四轮。
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const product of choices) {
      const values = new Float64Array(100);
      for (const [i, entry] of product.entries()) {
        const others = allocate(i, 'fixed', product);
        const baseline = others.at(-1).score;
        const scores = new Float64Array(100);
        for (const item of entry.candidates) {
          scores[item.price] = Math.max(
            scores[item.price],
            others[store.capacity - item.space].score + item.score - baseline,
          );
        }
        for (const p of prices) values[p] += scores[p];
      }
      const price = maximize((v) => values[v]);
      if (values[price] > values[product[0].fixed.price] + 1e-7) {
        for (const entry of product) entry.fixed.price = price;
        changed = true;
      }
    }
    if (!changed) break;
  }
  for (const [i, e] of g.EVENTS.entries()) {
    table[e.id] = {};
    function optimize(kind) {
      return allocate(i, kind)
        .at(-1)
        .items.sort((a, b) => b.returnOnSpace - a.returnOnSpace);
    }
    const adaptive = optimize();
    for (const name of strategies) {
      if (name === 'doubleShelf' || name === 'mistake' || name === 'market')
        table[e.id][name] = choices.map((options) => options[i][name]);
      else if (name === 'suggested' || name === 'fixed') table[e.id][name] = optimize(name);
      else if (name === 'overstock' || name === 'overstockClear')
        table[e.id][name] = adaptive.map((p) => ({ ...p, target: p.target * 2 }));
      else table[e.id][name] = adaptive;
    }
  }
  return table;
}

function run(g, store, difficulty, count, standardCount, limit) {
  const table = planTable(g, store, difficulty);
  const rows = [];
  for (const duration of [7, 14, 30, null]) {
    const n = duration === 7 && difficulty === 'standard' ? standardCount : count;
    const checkpoints =
      duration === null ? [30, 90, 365].filter((day) => day <= limit) : [duration];
    if (!checkpoints.length) continue;
    const samples = checkpoints.map(() => ({}));
    for (const name of strategies) {
      const stats = checkpoints.map(() => ({
        profits: [],
        firstWeek: [],
        days: 0,
        bankrupt: 0,
        stockout: 0,
        spoiled: 0,
        rescues: 0,
        recovered: 0,
      }));
      for (let seed = 0; seed < n; seed++) {
        let s = g.createGame(store.id, seed, duration, difficulty);
        let stockout = 0,
          spoiled = 0,
          rescues = 0,
          recovered = 0,
          firstWeek;
        for (const [i, day] of checkpoints.entries()) {
          while (s.status === 'playing' && s.day <= day) {
            const before = s;
            const id = g.getCurrentEvent(s).id;
            const credit = s.rescueDay !== null;
            const plan = table[id][name];
            for (const p of plan) {
              const price = name === 'forceDebt' && s.day === 1 ? 99 : p.price;
              if (price !== s.prices[p.id]) s = g.updatePrice(s, p.id, price);
              const want = p.target - s.inventory[p.id];
              if (want > 0) {
                const qty = Math.min(want, g.getMaxPurchase(s, p.id, credit));
                if (qty > 0) {
                  const buy = g.buyStock(s, p.id, qty, credit);
                  if (!buy.ok) throw new Error(buy.reason);
                  s = buy.state;
                }
              }
              if (
                (name === 'clearance' || name === 'overstockClear') &&
                before.inventory[p.id] > Math.ceil(p.expected) &&
                g.getClearanceQuantity(s, p.id) > 0
              )
                s = g.toggleClearance(s, p.id);
            }
            s = g.settleDay(s);
            audit(before, s);
            const r = s.pendingReceipt;
            for (const line of r.lines) if (line.stockout) stockout++;
            if (r.spoilageCost) spoiled++;
            if (r.rescueDay === 1) rescues++;
            if (r.rescueDay && r.debt === 0) recovered++;
            if (r.day === 7) firstWeek = s.totals.totalProfit / 10;
            s = g.acknowledgeReceipt(s);
          }
          const sample = stats[i];
          sample.profits.push(s.totals.totalProfit / 10);
          sample.firstWeek.push(firstWeek ?? s.totals.totalProfit / 10);
          sample.bankrupt += Number(s.endReason === 'bankruptcy');
          sample.days += s.totals.daysOperated;
          sample.stockout += stockout;
          sample.spoiled += spoiled;
          sample.rescues += rescues;
          sample.recovered += recovered;
        }
      }
      for (const [i, s] of stats.entries()) samples[i][name] = s;
    }
    for (const [i, day] of checkpoints.entries()) {
      const outcome = {};
      const all = samples[i];
      for (const [name, s] of Object.entries(all)) {
        outcome[name] = {
          firstWeek: distribution(s.firstWeek),
          profit: distribution(s.profits),
          days: s.days,
          lossRate: rate(s.profits.filter((p) => p < 0).length, n),
          bankruptcyRate: rate(s.bankrupt, n),
          stockoutRate: rate(s.stockout, s.days * store.products.length),
          spoilageRate: rate(s.spoiled, s.days),
          rescues: s.rescues,
          recovered: s.recovered,
          recoveryRate: rate(s.recovered, s.rescues),
          adaptiveMinus: compare(all.adaptive.profits, s.profits),
          ...(name === 'overstock'
            ? { clearanceMinus: compare(all.overstockClear.profits, s.profits) }
            : {}),
        };
      }
      rows.push({ store: store.id, difficulty, duration, day, n, outcome });
    }
  }
  return rows;
}

if (!isMainThread) {
  const g = await import(workerData.code);
  parentPort.on('message', ({ id, difficulty }) => {
    const rows = run(
      g,
      g.getStore(id),
      difficulty,
      workerData.n,
      workerData.standard,
      workerData.limit,
    );
    parentPort.postMessage(rows);
  });
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const n = Number(process.argv[2] ?? 1000),
    standard = Number(process.argv[3] ?? 10000),
    limit = Number(process.argv[4] ?? 365);
  const file = process.argv[5] ?? 'docs/BALANCE_V2.json';
  for (const value of [n, standard, limit])
    assert.ok(Number.isSafeInteger(value) && value > 0 && value <= 100000);
  const code = await bundle();
  const g = await import(code);
  const queue = g.STORES.flatMap((s) =>
    ['easy', 'standard', 'hard'].map((difficulty) => ({ id: s.id, difficulty })),
  );
  const rows = [];
  const pool = Math.min(12, Math.max(1, availableParallelism() - 2));
  await Promise.all(
    Array.from(
      { length: pool },
      () =>
        new Promise((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), {
            workerData: { code, n, standard, limit },
          });
          function next() {
            const job = queue.shift();
            if (job) w.postMessage(job);
            else w.terminate().then(resolve, reject);
          }
          w.on('error', reject);
          w.on('message', (result) => {
            console.error(result[0].store, result[0].difficulty, '✓');
            rows.push(...result);
            next();
          });
          next();
        }),
    ),
  );
  rows.sort(
    (a, b) =>
      a.store.localeCompare(b.store) ||
      a.difficulty.localeCompare(b.difficulty) ||
      (a.duration ?? 100) - (b.duration ?? 100) ||
      a.day - b.day,
  );
  await writeFile(
    file,
    JSON.stringify({ seedStart: 0, unit: '元', rates: '%', rows }, null, 2) + '\n',
  );
  console.error(file, rows.length, '组合');
}
