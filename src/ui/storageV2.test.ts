import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { createServer, loadEnv, type ViteDevServer } from 'vite';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import type { GameState } from '../game/v2';

declare global {
  interface Window {
    storageFixture: {
      saves: typeof import('./storageV2');
      rules: typeof import('../game/v2');
      v1: typeof import('../game');
    };
  }
}

let server: ViteDevServer;
let browser: Browser;
let context: BrowserContext;
let page: Page;
let url: string;

beforeAll(async () => {
  const { CHROME_PATH: executablePath } = loadEnv('test', '.', 'CHROME_PATH');
  browser = executablePath
    ? await chromium.launch({ executablePath, headless: true })
    : await chromium.launch({ channel: 'msedge', headless: true })
      .catch(() => chromium.launch({ channel: 'chrome', headless: true }))
      .catch(() => chromium.launch({ headless: true }));
  server = await createServer({
    configFile: false,
    server: { host: '127.0.0.1', port: 0, watch: null },
    plugins: [{
      name: 'storage-test-page',
      configureServer(instance) {
        instance.middlewares.use('/__storage-test', (_request, response) => {
          response.setHeader('Content-Type', 'text/html');
          response.end('<!doctype html><title>Storage test</title>');
        });
      },
    }],
  });
  await server.listen();
  url = new URL('/__storage-test', server.resolvedUrls!.local[0]).href;
}, 15_000);

afterAll(async () => {
  await server?.close();
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto(url);
});

afterEach(async () => {
  await context?.close();
});

async function loadFixture(target: Page) {
  const storageAvailable = await target.evaluate<boolean>(
    "import('/src/ui/storageV2.ts').then(() => true, () => false)",
  );
  expect(storageAvailable, 'v2 存档入口可以从浏览器载入').toBe(true);
  await target.evaluate(`(async () => {
    window.storageFixture = {
      saves: await import('/src/ui/storageV2.ts'),
      rules: await import('/src/game/v2/index.ts'),
      v1: await import('/src/game/index.ts'),
    };
  })()`);
}

it('旧版待收票可以查看，建立新版局后旧键原文仍相同', async () => {
  await loadFixture(page);
  const result = await page.evaluate(async () => {
    const { saves, rules, v1 } = window.storageFixture;
    const key = 'dingling-shop.save.v1';
    const legacy = v1.settleDay(v1.createGame('drinks', 9));
    const raw = JSON.stringify(legacy, null, 2);
    localStorage.setItem(key, raw);
    const old = saves.readLegacySave();
    const slot = await saves.openSaveSlotV2();
    const started = await slot.start(null, rules.createGame('fruit', 7, 14, 'easy'));
    return { old, started, rawPreserved: localStorage.getItem(key) === raw };
  });
  expect(result.old.saved).toMatchObject({ version: 1, pendingReceipt: 1 });
  expect(result.started).toMatchObject({ ok: true, saved: { revision: 1, state: { version: 2, duration: 14 } } });
  expect(result.rawPreserved).toBe(true);
});

it('刷新恢复待收小票和对应日账，重复收票只更新一次修订号', async () => {
  await loadFixture(page);
  const settled = await page.evaluate(async () => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    const start = await slot.start(null, rules.createGame('drinks', 12, 14, 'easy'));
    if (!start.ok) throw new Error(start.issue);
    const bought = await slot.commit(start.saved, { type: 'buy', productId: 'water', quantity: 4 });
    if (!bought.ok) throw new Error(bought.issue);
    return slot.commit(bought.saved, { type: 'settle' });
  });
  expect(settled).toMatchObject({ ok: true, saved: { revision: 3, state: { pendingReceipt: { day: 1 } } } });
  await page.reload();
  await loadFixture(page);
  const restored = await page.evaluate(async () => {
    const slot = await window.storageFixture.saves.openSaveSlotV2();
    if (!slot.saved) throw new Error(slot.issue ?? '缺少局');
    const history = await slot.readHistory(slot.saved.runId);
    const acknowledgements = await Promise.all([
      slot.commit(slot.saved, { type: 'acknowledge', day: 1 }),
      slot.commit(slot.saved, { type: 'acknowledge', day: 1 }),
    ]);
    return { saved: slot.saved, history, acknowledgements };
  });
  expect(restored.saved).toEqual(settled.ok && settled.saved);
  expect(restored.history).toEqual({ ok: true, records: [restored.saved.state.pendingReceipt], nextBeforeDay: null });
  expect(restored.acknowledgements).toEqual([
    { ok: true, saved: { ...restored.saved, revision: 4, state: { ...restored.saved.state, pendingReceipt: null } } },
    { ok: true, saved: { ...restored.saved, revision: 4, state: { ...restored.saved.state, pendingReceipt: null } } },
  ]);
});

it('两个标签同时写入时只提交一笔，旧局标识无法覆盖新局', async () => {
  await loadFixture(page);
  const started = await page.evaluate(async () => {
    const { saves, rules } = window.storageFixture;
    return (await saves.openSaveSlotV2()).start(null, rules.createGame('drinks', 7));
  });
  if (!started.ok) throw new Error(started.issue);
  const second = await context.newPage();
  await second.goto(url);
  await loadFixture(second);
  const change = async ({ expected, price }: { expected: typeof started.saved; price: number }) => {
    const slot = await window.storageFixture.saves.openSaveSlotV2();
    return slot.commit(expected, { type: 'price', productId: 'water', price });
  };
  const writes = await Promise.all([
    page.evaluate(change, { expected: started.saved, price: 5 }),
    second.evaluate(change, { expected: started.saved, price: 6 }),
  ]);
  expect(writes).toContainEqual({ ok: false, issue: 'conflict' });
  const winner = writes.find((result) => result.ok);
  expect(winner).toMatchObject({ saved: { revision: 2 } });
  const replacement = await page.evaluate(async () => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    return slot.start(slot.saved, rules.createGame('books', 8));
  });
  expect(replacement).toMatchObject({ ok: true, saved: { revision: 1, state: { storeId: 'books' } } });
  expect(await second.evaluate(change, { expected: started.saved, price: 7 })).toEqual({ ok: false, issue: 'conflict' });
});

it('拒绝非法初始现金、非法采购、越权清仓及未启用的应急赊购', async () => {
  await loadFixture(page);
  const result = await page.evaluate(async () => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    const initial = rules.createGame('drinks', 6);
    const badStart = await slot.start(null, { ...initial, cash: initial.cash + 1 });
    const started = await slot.start(null, initial);
    if (!started.ok) throw new Error(started.issue);
    const badQuantity = await slot.commit(started.saved, { type: 'buy', productId: 'water', quantity: -1 });
    const badPrice = await slot.commit(started.saved, { type: 'price', productId: 'water', price: 100 });
    const badClearance = await slot.commit(started.saved, { type: 'clearance', productId: 'water' });
    const badCredit = await slot.commit(started.saved, { type: 'buy', productId: 'water', quantity: 1, credit: true });
    return { badStart, badQuantity, badPrice, badClearance, badCredit, saved: (await saves.openSaveSlotV2()).saved };
  });
  expect(result.badStart).toEqual({ ok: false, issue: 'invalid' });
  expect(result.badQuantity).toMatchObject({ ok: false, issue: 'invalid', reason: 'invalid-quantity' });
  expect(result.badPrice).toEqual({ ok: false, issue: 'invalid' });
  expect(result.badClearance).toMatchObject({ ok: false, issue: 'invalid' });
  expect(result.badCredit).toMatchObject({ ok: false, issue: 'invalid', reason: 'credit-unavailable' });
  expect(result.saved).toMatchObject({ revision: 1, state: { day: 1, pendingReceipt: null, purchases: [], batches: [] } });
});

it('日账写入失败时回滚结算和待收票，同一修订可以重试成功', async () => {
  await loadFixture(page);
  const result = await page.evaluate(async () => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    const start = await slot.start(null, rules.createGame('drinks', 4));
    if (!start.ok) throw new Error(start.issue);
    const originalAdd = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'dayRecords') {
        this.transaction.abort();
        throw new DOMException('日账写入失败', 'QuotaExceededError');
      }
      return originalAdd.call(this, value, key);
    };
    let failure;
    try {
      failure = await slot.commit(start.saved, { type: 'settle' });
    } finally {
      IDBObjectStore.prototype.add = originalAdd;
    }
    const unchanged = await saves.openSaveSlotV2();
    const history = await unchanged.readHistory(start.saved.runId);
    const retried = await slot.commit(start.saved, { type: 'settle' });
    return { start, failure, saved: unchanged.saved, history, retried };
  });
  expect(result.failure).toEqual({ ok: false, issue: 'failed' });
  expect(result.saved).toEqual(result.start.ok && result.start.saved);
  expect(result.history).toEqual({ ok: true, records: [], nextBeforeDay: null });
  expect(result.retried).toMatchObject({ ok: true, saved: { revision: 2, state: { pendingReceipt: { day: 1 } } } });
});

it('周末有独立快照，恢复无限局时基于周快照重放，历史可跨周分页', async () => {
  await loadFixture(page);
  const result = await page.evaluate(async () => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    let current = await slot.start(null, rules.createGame('books', 12, null, 'easy'));
    for (let day = 1; day <= 9; day++) {
      if (!current.ok) throw new Error(current.issue);
      for (const product of rules.getStore('books').products) {
        const { state } = current.saved;
        const forecast = rules.getDemandForecast(state, product.id);
        const quantity = Math.min(
          rules.getMaxPurchase(state, product.id),
          forecast.minDemand - state.inventory[product.id],
        );
        if (quantity <= 0) continue;
        current = await slot.commit(current.saved, { type: 'buy', productId: product.id, quantity });
        if (!current.ok) throw new Error(`第 ${day} 天采购失败，${current.issue}`);
      }
      current = await slot.commit(current.saved, { type: 'settle' });
      if (!current.ok) throw new Error(`第 ${day} 天营业失败，${current.issue}`);
      current = await slot.commit(current.saved, { type: 'acknowledge', day });
    }
    if (!current.ok) throw new Error(current.issue);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('dingling-shop.save.v2');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const snapshot = await new Promise<unknown>((resolve, reject) => {
      const request = db.transaction('weeklySnapshots').objectStore('weeklySnapshots').get([current.saved.runId, 7]);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    const restored = await saves.openSaveSlotV2();
    const latest = await restored.readHistory(current.saved.runId, undefined, 4);
    if (!latest.ok) throw new Error(latest.issue);
    const earlier = await restored.readHistory(current.saved.runId, latest.nextBeforeDay ?? undefined);
    if (!earlier.ok) throw new Error(earlier.issue);
    return {
      restored: restored.saved,
      latest: latest.records.map(({ day }) => day),
      earlier: earlier.records.map(({ day }) => day),
      end: earlier.nextBeforeDay,
      snapshot,
    };
  });
  expect(result.snapshot).toMatchObject({ day: 7, state: { totals: { daysOperated: 7 } } });
  expect(result.restored).toMatchObject({ state: { duration: null, day: 10, totals: { daysOperated: 9 } } });
  expect(result.latest).toEqual([6, 7, 8, 9]);
  expect(result.earlier).toEqual([1, 2, 3, 4, 5]);
  expect(result.end).toBeNull();
});

it('拒绝非法改价的旧数据，完整重放后保留合法的多笔临期采购', async () => {
  await loadFixture(page);
  const result = await page.evaluate(async () => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    const started = await slot.start(null, rules.createGame('fruit', 5, 14, 'easy'));
    if (!started.ok) throw new Error(started.issue);
    const first = await slot.commit(started.saved, { type: 'buy', productId: 'banana', quantity: 2 });
    if (!first.ok) throw new Error(first.issue);
    const second = await slot.commit(first.saved, { type: 'buy', productId: 'banana', quantity: 3 });
    if (!second.ok) throw new Error(second.issue);
    const marked = await slot.commit(second.saved, { type: 'clearance', productId: 'banana' });
    if (!marked.ok) throw new Error(marked.issue);
    const valid = await saves.openSaveSlotV2();
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('dingling-shop.save.v2');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('current', 'readwrite');
      const store = transaction.objectStore('current');
      store.put({ ...marked.saved, state: { ...marked.saved.state, prices: { ...marked.saved.state.prices, banana: 100 } } }, 'current');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
    return { valid: valid.saved, invalid: (await saves.openSaveSlotV2()).issue };
  });
  expect(result.valid?.state).toMatchObject({
    inventory: { banana: 5 },
    clearance: { banana: true },
    batches: [{ id: '1-1', quantity: 2, expiresDay: 2 }, { id: '1-2', quantity: 3, expiresDay: 2 }],
  });
  expect(result.invalid).toBe('invalid');
});

it('刷新拒绝被篡改的日账，损坏局仍按已读修订可重新开始', async () => {
  await loadFixture(page);
  const result = await page.evaluate(async () => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    const started = await slot.start(null, rules.createGame('drinks', 3));
    if (!started.ok) throw new Error(started.issue);
    const settled = await slot.commit(started.saved, { type: 'settle' });
    if (!settled.ok) throw new Error(settled.issue);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('dingling-shop.save.v2');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('dayRecords', 'readwrite');
      const store = transaction.objectStore('dayRecords');
      const request = store.get([settled.saved.runId, 1]);
      request.onsuccess = () => {
        const entry = request.result;
        entry.record.closingCash += 1;
        store.put(entry);
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
    const corrupted = await saves.openSaveSlotV2();
    const replaced = await corrupted.start(corrupted.identity, rules.createGame('books', 4));
    return { saved: corrupted.saved, issue: corrupted.issue, replaced };
  });
  expect(result).toMatchObject({ saved: null, issue: 'invalid', replaced: { ok: true, saved: { state: { storeId: 'books' } } } });
});

it.each(['runId', 'revision'] as const)('确认覆盖后可替换 %s 损坏的存档', async field => {
  await loadFixture(page);
  const result = await page.evaluate(async field => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    const started = await slot.start(null, rules.createGame('drinks', 3));
    if (!started.ok) throw new Error(started.issue);
    const settled = await slot.commit(started.saved, { type: 'settle' });
    if (!settled.ok) throw new Error(settled.issue);
    const raw: Record<string, unknown> = { ...settled.saved };
    if (field === 'runId') delete raw.runId;
    else raw.revision = NaN;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('dingling-shop.save.v2');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('current', 'readwrite');
      transaction.objectStore('current').put(raw, 'current');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    const damaged = await saves.openSaveSlotV2();
    const next = rules.createGame('books', 4);
    const skippedConfirmation = await damaged.start(damaged.identity, next);
    const replaced = await damaged.start(damaged.identity, next, damaged.replacement);
    const ledgerCount = await new Promise<number>((resolve, reject) => {
      const request = db.transaction('dayRecords').objectStore('dayRecords').count();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    const restored = await saves.openSaveSlotV2();
    return { identity: damaged.identity, issue: damaged.issue, skippedConfirmation, replaced, restored: restored.saved, ledgerCount };
  }, field);
  expect(result).toMatchObject({
    identity: null,
    issue: 'invalid',
    skippedConfirmation: { ok: false, issue: 'invalid' },
    replaced: { ok: true, saved: { revision: 1, state: { storeId: 'books' } } },
    ledgerCount: 0,
  });
  expect(result.restored).toEqual(result.replaced.ok && result.replaced.saved);
});

it('原始损坏槽位变化后旧覆盖确认失效，其他页面写入的新局仍保留', async () => {
  await loadFixture(page);
  const other = await context.newPage();
  await other.goto(url);
  await loadFixture(other);
  await page.evaluate(async () => {
    await window.storageFixture.saves.openSaveSlotV2();
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('dingling-shop.save.v2');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('current', 'readwrite');
      transaction.objectStore('current').put({ revision: -1 }, 'current');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
  });
  const stale = await page.evaluateHandle(() => window.storageFixture.saves.openSaveSlotV2());
  await other.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('dingling-shop.save.v2');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('current', 'readwrite');
      transaction.objectStore('current').put({ revision: -2 }, 'current');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
  });
  const replaceStale = () => page.evaluate(slot => {
    const { rules } = window.storageFixture;
    return slot.start(slot.identity, rules.createGame('books', 5), slot.replacement);
  }, stale);
  expect(await replaceStale()).toEqual({ ok: false, issue: 'conflict' });
  const winner = await other.evaluate(async () => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    return slot.start(slot.identity, rules.createGame('fruit', 4), slot.replacement);
  });
  expect(winner).toMatchObject({ ok: true, saved: { state: { storeId: 'fruit' } } });
  expect(await replaceStale()).toEqual({ ok: false, issue: 'conflict' });
  expect(await page.evaluate(async () => (await window.storageFixture.saves.openSaveSlotV2()).saved)).toEqual(winner.ok && winner.saved);
  await stale.dispose();
});

it.each(['profit', 'inventory', 'batch'] as const)('拒绝同时篡改周快照和当前局的 %s', async field => {
  await loadFixture(page);
  const result = await page.evaluate(async field => {
    const { saves, rules } = window.storageFixture;
    const slot = await saves.openSaveSlotV2();
    let current = await slot.start(null, rules.createGame('books', 12, null, 'easy'));
    for (let day = 1; day <= 8; day++) {
      if (!current.ok) throw new Error(current.issue);
      if (day === 7) {
        current = await slot.commit(current.saved, { type: 'price', productId: 'textbook', price: 99 });
        if (!current.ok) throw new Error(current.issue);
        current = await slot.commit(current.saved, { type: 'buy', productId: 'textbook', quantity: 1 });
        if (!current.ok) throw new Error(current.issue);
      }
      for (const product of rules.getStore('books').products) {
        const { state } = current.saved;
        const forecast = rules.getDemandForecast(state, product.id);
        const quantity = Math.min(rules.getMaxPurchase(state, product.id), forecast.minDemand - state.inventory[product.id]);
        if (quantity <= 0) continue;
        current = await slot.commit(current.saved, { type: 'buy', productId: product.id, quantity });
        if (!current.ok) throw new Error(current.issue);
      }
      current = await slot.commit(current.saved, { type: 'settle' });
      if (!current.ok) throw new Error(current.issue);
      current = await slot.commit(current.saved, { type: 'acknowledge', day });
    }
    if (!current.ok) throw new Error(current.issue);
    const original = (await saves.openSaveSlotV2()).saved;
    if (!original || !original.state.batches.some(batch => batch.productId === 'textbook')) {
      throw new Error('第 8 天需要可恢复的库存批次');
    }
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('dingling-shop.save.v2');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(['current', 'weeklySnapshots'], 'readwrite');
      function alter(storeName: string, key: IDBValidKey) {
        const store = transaction.objectStore(storeName);
        const request = store.get(key);
        request.onsuccess = () => {
          const entry = request.result as { state: GameState };
          if (field === 'profit') entry.state.totals.totalProfit += 100_000;
          if (field === 'inventory') entry.state.batches.find(batch => batch.productId === 'textbook')!.quantity += 1;
          if (field === 'batch') entry.state.batches.find(batch => batch.productId === 'textbook')!.arrivedDay = 0;
          if (storeName === 'current') store.put(entry, key);
          else store.put(entry);
        };
      }
      alter('current', 'current');
      alter('weeklySnapshots', [current.saved.runId, 7]);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
    const restored = await saves.openSaveSlotV2();
    return { issue: restored.issue, saved: restored.saved };
  }, field);
  expect(result).toEqual({ issue: 'invalid', saved: null });
});
