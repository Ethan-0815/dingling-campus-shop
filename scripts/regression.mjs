import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const database = 'dingling-shop.save.v2';
let browser, server;
before(async () => {
  const executablePath = process.env.CHROME_PATH ?? [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find(existsSync);
  browser = await chromium.launch({ executablePath, headless: true });
  server = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null } });
  await server.listen();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function setup(t) {
  const context = await browser.newContext({ locale: 'zh-CN', reducedMotion: 'reduce' });
  context.setDefaultTimeout(5000);
  t.after(() => context.close());
  const page = await context.newPage();
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('.start-screen').waitFor();
  return page;
}

async function secondTab(page) {
  const other = await page.context().newPage();
  await other.goto(page.url());
  await other.locator('.start-screen,.game-screen').waitFor();
  return other;
}

const start = page => page.locator('.btn--hero-cta').click();
const buy = page => page.locator('.btn--buy').first().click();
const openShop = page => page.locator('.btn--open-shop').click();
const waitForSave = page => page.locator('[data-saved="true"]').waitFor({ state: 'attached' });
const warning = page => page.locator('.storage-warning');

async function startShop(page) {
  await start(page);
  await page.locator('.game-screen').waitFor();
  await waitForSave(page);
}

async function buyAndSave(page) {
  await buy(page);
  await page.locator('.ledger-feedback.is-success').waitFor();
  await waitForSave(page);
}

async function read(page) {
  return page.evaluate(async database => {
    function result(request) {
      return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    const db = await result(indexedDB.open(database));
    try {
      const tx = db.transaction(['current', 'dayRecords']);
      const [current, days] = await Promise.all([
        result(tx.objectStore('current').get('current')),
        result(tx.objectStore('dayRecords').getAll()),
      ]);
      if (!current) return null;
      return {
        ...current.state,
        runId: current.runId,
        revision: current.revision,
        records: days.filter(day => day.runId === current.runId).map(day => day.record),
      };
    } finally {
      db.close();
    }
  }, database);
}

test('01 两个空首页先后开店，第二页不能直接覆盖第一家店', async t => {
  const a = await setup(t);
  const b = await secondTab(a);
  await startShop(a);
  await buyAndSave(a);
  const saved = await read(a);
  assert.equal(saved.inventory.water, 1);
  await b.locator('.store-ticket[data-store="stationery"]').click();
  await start(b);
  await warning(b).getByRole('button', { name: '载入最新存档' }).waitFor();
  assert.equal(saved.storeId, 'drinks');
  assert.deepEqual(await read(b), saved);
});

test('01 旧标签页进货不能回滚已结算的日期', async t => {
  const a = await setup(t);
  await startShop(a);
  await buyAndSave(a);
  const b = await secondTab(a);
  await openShop(a);
  await a.locator('.receipt-ack').click();
  await a.locator('.receipt-ack').waitFor({ state: 'detached' });
  await waitForSave(a);
  const settled = await read(a);
  assert.deepEqual([settled.day, settled.pendingReceipt, settled.records.length], [2, null, 1]);
  assert.equal(settled.cash, settled.records[0].closingCash);
  await buy(b);
  const reload = warning(b).getByRole('button', { name: '载入最新存档' });
  await reload.waitFor();
  assert.deepEqual(await read(b), settled);
  await reload.click();
  await b.locator('.shop-overline').filter({ hasText: /第 2/ }).waitFor();
});

test('01 等待覆盖确认时其他页已进货，旧确认失效', async t => {
  const a = await setup(t);
  await startShop(a);
  const b = await secondTab(a);
  await b.locator('.btn--topbar-restart').click();
  await b.locator('.confirm-actions').waitFor();
  await buyAndSave(a);
  const bought = await read(a);
  assert.equal(bought.inventory.water, 1);
  await b.locator('.confirm-actions .btn--danger').click();
  await warning(b).getByRole('button', { name: '载入最新存档' }).waitFor();
  assert.deepEqual(await read(b), bought);
});

test('01 启动读档短暂失败，恢复后新局不能覆盖未读到的旧档', async t => {
  const page = await setup(t);
  await startShop(page);
  await buyAndSave(page);
  const bought = await read(page);
  await page.addInitScript(database => {
    if (sessionStorage.getItem('read-restored')) return;
    const original = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, ...args) {
      if (name === database) throw new DOMException('拒绝读取', 'SecurityError');
      return original.call(this, name, ...args);
    };
    window.restoreRead = () => {
      IDBFactory.prototype.open = original;
      sessionStorage.setItem('read-restored', 'true');
    };
  }, database);
  await page.reload();
  await page.locator('.start-screen').waitFor();
  await warning(page).getByRole('button', { name: '重新读取' }).waitFor();
  await page.evaluate(() => window.restoreRead());
  await start(page);
  assert.deepEqual(await read(page), bought);
  await warning(page).getByRole('button', { name: '重新读取' }).click();
  await page.locator('.game-screen').waitFor();
  await waitForSave(page);
  assert.deepEqual(await read(page), bought);
});

test('02 逐键输入 100 后回车不会把前两位当成售价', async t => {
  const page = await setup(t);
  await startShop(page);
  await buyAndSave(page);
  const price = page.locator('.price-input').first();
  const initialPrice = (await read(page)).prices.water;
  await price.fill('');
  await price.pressSequentially('100');
  await price.press('Enter');
  assert.equal((await read(page)).prices.water, initialPrice);
  assert.equal(await price.inputValue(), String(initialPrice));
  await openShop(page);
  await page.locator('.receipt-ack').waitFor();
  await waitForSave(page);
  assert.equal((await read(page)).records[0].lines[0].price, initialPrice);
});

test('02 合法售价只在提交时写入，直接营业用最终价格', async t => {
  const page = await setup(t);
  await startShop(page);
  await buyAndSave(page);
  const price = page.locator('.price-input').first();
  const initialPrice = (await read(page)).prices.water;
  await price.fill('10');
  assert.equal((await read(page)).prices.water, initialPrice);
  await openShop(page);
  await page.locator('.receipt-ack').waitFor();
  await waitForSave(page);
  assert.equal((await read(page)).records[0].lines[0].price, 10);
});

test('02 Escape 取消未提交的价格', async t => {
  const page = await setup(t);
  await startShop(page);
  const price = page.locator('.price-input').first();
  const initial = await read(page);
  await price.fill('8');
  await price.press('Escape');
  assert.equal(await price.inputValue(), String(initial.prices.water));
  assert.deepEqual(await read(page), initial);
});

async function seventhDay(t, pending = false) {
  const page = await setup(t);
  await page.evaluate(async pending => {
    const g = await import('/src/game/v2/index.ts');
    const { openSaveSlotV2 } = await import('/src/ui/storageV2.ts');
    const slot = await openSaveSlotV2();
    let saved;
    function accept(result) {
      if (!result.ok) throw new Error(`末日测试准备失败，${result.reason ?? result.issue}`);
      saved = result.saved;
    }
    accept(await slot.start(null, g.createGame('books', 12, 7, 'easy')));
    for (let day = 1; day < 7; day++) {
      for (const { id } of g.getStore('books').products) {
        const { state } = saved;
        const count = Math.min(g.getMaxPurchase(state, id), g.getDemandForecast(state, id).minDemand - state.inventory[id]);
        if (count > 0) accept(await slot.commit(saved, { type: 'buy', productId: id, quantity: count }));
      }
      accept(await slot.commit(saved, { type: 'settle' }));
      accept(await slot.commit(saved, { type: 'acknowledge', day }));
    }
    if (saved.state.day !== 7 || saved.state.status !== 'playing' || Object.values(saved.state.inventory).some(Boolean)) {
      throw new Error('末日测试需要一局可继续的空店');
    }
    if (pending) accept(await slot.commit(saved, { type: 'settle' }));
  }, pending);
  await page.reload();
  await page.locator(pending ? '.receipt-ack' : '.game-screen').waitFor();
  return page;
}

async function blockWrites(page) {
  await page.evaluate(database => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.transaction.db.name === database && this.name === 'current') {
        window.blockedWriteAttempts += 1;
        this.transaction.abort();
        throw new DOMException('空间不足', 'QuotaExceededError');
      }
      return original.apply(this, args);
    };
    window.blockedWriteAttempts = 0;
    window.restoreWrite = () => { IDBObjectStore.prototype.put = original; };
  }, database);
}

test('05 末日结算写入失败，小票内可见警告且能重试同一笔结算', async t => {
  const page = await seventhDay(t);
  const previous = await read(page);
  await blockWrites(page);
  await openShop(page);
  await page.getByRole('button', { name: '就空店营业' }).click();
  await page.locator('.receipt-ack').waitFor();
  const dialog = page.getByRole('dialog');
  await dialog.locator('.storage-warning').waitFor();
  assert.equal(previous.records.length, 6);
  assert.deepEqual(await read(page), previous);
  await page.evaluate(() => window.restoreWrite());
  await dialog.getByRole('button', { name: /重试保存/ }).click();
  await waitForSave(page);
  await dialog.locator('.storage-warning').waitFor({ state: 'detached' });
  const saved = await read(page);
  assert.deepEqual([saved.pendingReceipt.day, saved.records.length, saved.revision], [7, 7, previous.revision + 1]);
  assert.equal(saved.cash, saved.pendingReceipt.closingCash);
});

test('05 末日收票写入失败，总账保留未保存提示直到重试成功', async t => {
  const page = await seventhDay(t, true);
  const previous = await read(page);
  await blockWrites(page);
  await page.locator('.receipt-ack').click();
  await page.locator('.summary-screen').waitFor();
  const unsaved = warning(page).filter({ hasText: /未保存/ });
  await unsaved.waitFor();
  assert.equal(previous.pendingReceipt.day, 7);
  assert.deepEqual(await read(page), previous);
  await unsaved.getByRole('button', { name: '重试保存' }).click();
  await page.waitForFunction(() => window.blockedWriteAttempts === 2);
  assert.deepEqual(await read(page), previous);
  assert.equal(await unsaved.isVisible(), true);
  await page.evaluate(() => window.restoreWrite());
  await unsaved.getByRole('button', { name: '重试保存' }).click();
  await waitForSave(page);
  await unsaved.waitFor({ state: 'detached' });
  await page.reload();
  await page.locator('.summary-screen').waitFor();
  const saved = await read(page);
  assert.deepEqual([saved.status, saved.pendingReceipt, saved.records.length], ['finished', null, 7]);
  assert.equal(saved.revision, previous.revision + 1);
});

for (const action of ['换日', '同店重开']) {
  test('06 ' + action + '后不再显示过期的进货金额', async t => {
    const page = await setup(t);
    await startShop(page);
    const original = await read(page);
    await buyAndSave(page);
    const feedback = page.locator('.ledger-feedback');
    const bought = await read(page);
    const amount = `¥${bought.cash / 10}`;
    assert.notEqual(bought.cash, original.cash);
    assert.ok((await feedback.innerText()).includes(amount));
    if (action === '换日') {
      await openShop(page);
      await page.locator('.receipt-ack').click();
      await page.locator('.receipt-ack').waitFor({ state: 'detached' });
      await waitForSave(page);
      assert.equal((await read(page)).day, 2);
    } else {
      await page.locator('.btn--topbar-restart').click();
      await page.locator('.confirm-actions .btn--danger').click();
      await waitForSave(page);
      const restarted = await read(page);
      assert.equal(restarted.cash, original.cash);
      assert.notEqual(restarted.runId, original.runId);
    }
    await feedback.filter({ hasText: amount }).waitFor({ state: 'detached' });
  });
}

test('07 空店最后一天明确告知收票后进入总账', async t => {
  const page = await seventhDay(t);
  await openShop(page);
  const message = await page.locator('.confirm-copy').innerText();
  assert.doesNotMatch(message, /明天|下一天/);
  assert.match(message, /总账|总结/);
  await page.getByRole('button', { name: '就空店营业' }).click();
  await page.locator('.receipt-ack').click();
  await page.locator('.summary-screen').waitFor();
  await waitForSave(page);
  assert.equal((await read(page)).status, 'finished');
});
