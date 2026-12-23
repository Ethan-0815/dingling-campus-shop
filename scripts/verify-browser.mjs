/**
 * 浏览器端验收：用真实 Edge / Chrome + Playwright 走完核心经营闭环。
 * 前置：npm run dev 已启动；可用 APP_URL 指定地址。
 * 运行：npm run verify:browser
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const APP_URL = process.env.APP_URL ?? 'http://127.0.0.1:5173/';
const executablePath = process.env.CHROME_PATH ?? [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find(existsSync);
const shots = 'docs/screenshots/v2';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const checks = [];
function ok(name) {
  checks.push(name);
  console.log(`  ✓ ${name}`);
}

const browser = await chromium.launch({ headless: true, executablePath });
const consoleErrors = [];
const externalRequests = new Set();
const origin = new URL(APP_URL).origin;

async function isolatedPage(options) {
  const context = await browser.newContext({ locale: 'zh-CN', ...options });
  context.setDefaultTimeout(6000);
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== origin && url.protocol !== 'data:') externalRequests.add(url.href);
  });
  return page;
}

const page = await isolatedPage({ viewport: { width: 1440, height: 900 } });

// 只读同一事务内的 v2 当前存档与逐日明细，验收无需加载开发环境的引擎模块。
async function readState(target = page) {
  await target.locator('[data-saved=true]').waitFor({ state: 'attached' });
  return target.evaluate(async () => {
    function result(request) {
      return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    const db = await result(indexedDB.open('dingling-shop.save.v2'));
    try {
      const tx = db.transaction(['current', 'dayRecords'], 'readonly');
      const [save, rows] = await Promise.all([
        result(tx.objectStore('current').get('current')),
        result(tx.objectStore('dayRecords').getAll()),
      ]);
      if (!save) return null;
      const records = rows.filter(row => row.runId === save.runId).map(row => row.record);
      return { ...save.state, runId: save.runId, records };
    } finally {
      db.close();
    }
  });
}
async function waitForState(predicate, label, timeout = 3000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const state = await readState();
    if (state && predicate(state)) return state;
    await sleep(40);
  }
  throw new Error(`等待状态超时：${label}`);
}
function money(amount, signed = false) {
  const sign = amount < 0 ? '−' : signed && amount > 0 ? '+' : '';
  return sign + '¥' + (Math.abs(amount) / 10).toLocaleString('zh-CN');
}
function rowOf(name) {
  return page.locator('.ledger-row').filter({ hasText: name });
}
async function settle(expectedDay) {
  await page.locator('.btn--open-shop').click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible' });
  const settled = await waitForState(
    (state) => state.pendingReceipt?.day === expectedDay && state.records.length === expectedDay,
    `第 ${expectedDay} 天已结算`,
  );
  const record = settled.records[expectedDay - 1];
  assert.deepEqual(settled.pendingReceipt, record);
  assert.equal(record.lines.length, 5);
  assert.equal(record.totalRevenue, record.lines.reduce((sum, line) => sum + line.revenue, 0));
  assert.equal(record.totalCogs, record.lines.reduce((sum, line) => sum + line.cogs, 0));
  assert.equal(record.spoilageCost, record.lines.reduce((sum, line) => sum + line.spoiled * line.cost * 10, 0));
  assert.equal(record.profit, record.totalRevenue - record.totalCogs - record.spoilageCost - record.rentDue);
  assert.equal(record.closingCash, record.openingCash - record.purchaseSpend + record.totalRevenue - record.rentPaid - record.debtPayment);
  assert.equal(settled.cash, record.closingCash);
  for (const line of record.lines) {
    assert.equal(line.sold, Math.min(line.stockBeforeSale, line.demand));
    assert.equal(line.leftover, line.stockBeforeSale - line.sold - line.spoiled);
    assert.equal(settled.inventory[line.productId], line.leftover);
  }
  await page.locator('.receipt-dialog:focus-within').waitFor();
  assert.equal(await dialog.count(), 1);
  assert.equal(
    await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null),
    true,
    '打开小票后焦点应留在对话框内',
  );
  return settled;
}

try {
  console.log('1. 开局首页、选店与帮助');
  await page.goto(APP_URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(1250);
  assert.equal(await page.title(), '叮铃小店 · 校园经营手账');
  assert.equal(await page.locator('.start-screen').count(), 1);
  assert.equal(await page.getByRole('radio').count(), 5);
  assert.equal(await page.getByRole('radio', { name: /饮品店/ }).getAttribute('aria-checked'), 'true');
  for (const [id, sign] of Object.entries({
    stationery: '文具小铺', convenience: '便利小铺', fruit: '水果小铺', books: '校园书店', drinks: '饮品小铺',
  })) {
    const ticket = page.locator(`.store-ticket[data-store="${id}"]`);
    await ticket.click();
    assert.equal(await ticket.getAttribute('aria-checked'), 'true');
    assert.ok((await page.locator('.shopfront-sign').textContent()).includes(sign));
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.screenshot({ path: `${shots}/01-home.png` });
  await page.screenshot({ path: `${shots}/01-home-full.png`, fullPage: true });
  ok('首页无外网素材、五种店铺可选择、门面随选店切换、无横向溢出');

  await page.getByRole('button', { name: /先翻翻经营手册/ }).click();
  const helpDialog = page.getByRole('dialog');
  await page.locator('[role=dialog]:focus-within').waitFor();
  assert.match(await helpDialog.innerText(), /先读一遍，再开张/);
  assert.match(await helpDialog.innerText(), /价格因子/);
  assert.equal(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null), true);
  await page.keyboard.press('Escape');
  await sleep(400);
  assert.equal(await page.getByRole('dialog').count(), 0);
  ok('经营手册可打开，焦点进入对话框，Escape 关闭并恢复页面');

  console.log('2. 创建新局、零库存确认与输入边界');
  await page.getByRole('button', { name: /领 130 元，开店/ }).click();
  await page.locator('.game-screen').waitFor({ state: 'visible' });
  await sleep(450);
  assert.equal(await page.evaluate(() => scrollY), 0, '进入经营台应从页首开始');
  let state = await waitForState((s) => s.day === 1, '新局写入存档');
  assert.equal(state.version, 2);
  assert.equal(state.storeId, 'drinks');
  assert.equal(state.difficulty, 'standard');
  assert.equal(state.duration, 7);
  assert.equal(state.cash, 1300);
  assert.equal(state.status, 'playing');
  assert.equal(state.records.length, 0);
  assert.deepEqual(Object.values(state.inventory).filter((n) => n !== 0), []);
  assert.equal(state.eventOrder.length, 7);
  assert.equal(new Set(state.eventOrder).size, 7);
  ok('新局从 130 元、0 库存、第 1 天开始，并立刻自动存档');

  await page.locator('.btn--open-shop').click();
  let zeroDialog = page.getByRole('dialog');
  await zeroDialog.waitFor({ state: 'visible' });
  assert.match(await zeroDialog.innerText(), /空着货架，也要开始营业/);
  assert.equal((await readState()).records.length, 0, '仅弹出确认时不应结算');
  await zeroDialog.getByRole('button', { name: '回去进点货' }).click();
  await sleep(380);
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.equal((await readState()).day, 1);
  ok('零库存点击“开始营业”先确认；取消后不产生结算');

  const water = rowOf('矿泉水');
  await water.getByRole('textbox', { name: '矿泉水进货数量，正整数件' }).fill('5');
  await water.getByRole('button', { name: /确认进货/ }).click();
  state = await waitForState((s) => s.inventory.water === 5, '矿泉水进货');
  assert.equal(state.cash, 1200);
  assert.equal(state.purchasedToday.water, 5);
  assert.match(await page.locator('.ledger-feedback').innerText(), /已进货：矿泉水 × 5 件，花去 ¥10/);
  assert.match(await page.locator('.cash-figure').innerText(), /120/);
  ok('确认进货立即扣款、加库存并播报成功反馈');

  const price = water.getByRole('textbox', { name: /矿泉水今日售价/ });
  await price.fill('4');
  await price.press('Enter');
  state = await waitForState((s) => s.prices.water === 4, '矿泉水改价');
  assert.match(await water.locator('.margin-chip').innerText(), /每件毛利 \+¥2/);
  await price.fill('0');
  await price.press('Enter');
  await sleep(150);
  assert.match(await water.locator('.inline-error').innerText(), /不是有效售价/);
  assert.equal((await readState()).prices.water, 4, '非法售价不能写入');
  assert.equal(await price.inputValue(), '4', '非法输入后恢复为已生效价格');
  await price.fill('4');
  await sleep(80);
  ok('整数改价生效、毛利联动；0 元等非法输入被拒绝并恢复');

  const milk = rowOf('盒装牛奶');
  await milk.locator('.qty-input').fill('31');
  await milk.locator('.btn--buy').click();
  assert.match(await page.locator('.ledger-feedback').innerText(), /现金不够：盒装牛奶 × 31 件需要 ¥124，柜存只有 ¥120，还差 ¥4/);
  assert.deepEqual(await readState(), state);
  ok('现金不足的进货被拒绝，不扣款、不加库存，并说明差额');

  const tea = rowOf('柠檬茶');
  await tea.locator('.qty-input').fill('34');
  await tea.locator('.btn--buy').click();
  assert.match(await page.locator('.ledger-feedback').innerText(), /仓位不足，最多可进 33 件/);
  assert.deepEqual(await readState(), state);
  ok('余额足够但仓位不足时整笔拒绝，显示剩余仓位可容纳的数量');

  await tea.getByRole('textbox', { name: '柠檬茶进货数量，正整数件' }).fill('10');
  await tea.getByRole('button', { name: /确认进货/ }).click();
  await waitForState((s) => s.inventory['lemon-tea'] === 10, '柠檬茶进货');
  await milk.getByRole('textbox', { name: '盒装牛奶进货数量，正整数件' }).fill('8');
  await milk.getByRole('button', { name: /确认进货/ }).click();
  state = await waitForState((s) => s.inventory['box-milk'] === 8, '盒装牛奶进货');
  assert.deepEqual(
    { cash: state.cash, water: state.inventory.water, tea: state.inventory['lemon-tea'], milk: state.inventory['box-milk'] },
    { cash: 580, water: 5, tea: 10, milk: 8 },
  );
  await page.evaluate(() => scrollTo(0, 0));
  await sleep(250);
  await page.screenshot({ path: `${shots}/02-dashboard.png` });
  // 仅为了完整页面展示图：临时取消粘性定位，避免整页截图把 CTA 截在商品行中间。
  const showcaseStyle = await page.addStyleTag({ content: '.checkout-dock { position: static !important; }' });
  await page.screenshot({ path: `${shots}/02-dashboard-full.png`, fullPage: true });
  await showcaseStyle.evaluate((element) => element.remove());
  ok('多次追加进货只增不减，现金与库存一致（58 元 / 5、10、8 件）');

  console.log('3. 日结算小票、事件对照、刷新恢复');
  const settled = await settle(1);
  const receiptText = await page.getByRole('dialog').innerText();
  const record1 = settled.records[0];
  assert.equal(record1.openingCash, 1300);
  assert.equal(record1.purchaseSpend, 720);
  assert.equal(record1.rentDue, 590);
  assert.equal(record1.closingCash, 580 + record1.totalRevenue - record1.rentPaid);
  for (const label of ['一、今日卖了多少', '销售额', '已售成本', '当日净利润', '打烊现金', '应计租金', '报损', '还款', '当日盈亏', '二、柜台现金桥', '三、今日事件，实际改变了多少', '无事件需求', '事件后', '四、库存去了哪里', '收下小票，迎接明天']) {
    assert.ok(receiptText.includes(label), `小票应包含“${label}”`);
  }
  assert.ok(receiptText.includes(money(record1.closingCash)), '小票应展示结存现金');
  assert.equal(await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null), true);
  await page.screenshot({ path: `${shots}/03-receipt.png` });
  const receiptScroll = page.getByRole('dialog').locator('.receipt-scroll');
  await receiptScroll.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await sleep(200);
  await page.screenshot({ path: `${shots}/03-receipt-bottom.png` });
  ok('小票列出销量/销售额/已售成本/盈亏/现金桥/库存结转/事件前后需求对照，且账实相等');

  await page.reload({ waitUntil: 'networkidle' });
  await sleep(650);
  assert.equal(await page.getByRole('dialog').count(), 1, '刷新后应恢复待收的小票');
  assert.match(await page.getByRole('dialog').getByRole('heading').first().innerText(), /第 1 天，营业结束/);
  assert.deepEqual(await readState(), settled);
  await page.keyboard.press('Escape');
  await sleep(500);
  assert.equal(await page.getByRole('dialog').count(), 0);
  state = await waitForState((s) => s.pendingReceipt === null, '收票清除 pendingReceipt');
  assert.equal(state.day, 2);
  assert.equal(await page.evaluate(() => scrollY), 0, '确认小票后新一天应回到页首');
  assert.match(await page.locator('.shop-overline').innerText(), /第 2 \/ 7 天/);
  ok('刷新仍恢复待确认小票；Escape 等同收票、幂等，进入第 2 天并回顶');

  await page.reload({ waitUntil: 'networkidle' });
  await sleep(600);
  assert.equal(await page.locator('.game-screen').count(), 1);
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.match(await page.locator('.shop-overline').innerText(), /第 2 \/ 7 天/);
  assert.deepEqual(await readState(), state);
  ok('普通刷新恢复第 2 天，现金、库存、日期从存档续上');

  await page.getByRole('button', { name: '返回首页，保留存档' }).click();
  await page.locator('.start-screen').waitFor({ state: 'visible' });
  assert.match(await page.locator('.saved-docket').innerText(), /饮品店/);
  assert.match(await page.locator('.saved-docket').innerText(), /第 2 天/);
  assert.match(await page.locator('.saved-docket').innerText(), /继续经营/);
  await page.screenshot({ path: `${shots}/07-home-saved.png`, fullPage: true });
  await page.locator('.saved-docket').getByRole('button', { name: /继续经营/ }).click();
  await page.locator('.game-screen').waitFor({ state: 'visible' });
  assert.equal((await readState()).day, 2);
  ok('回首页保留存档并显示继续经营入口，可回到原进度');

  console.log('4. 重开确认与覆盖');
  await page.getByRole('button', { name: /重新开局，会先要求确认/ }).click();
  let confirm = page.getByRole('dialog');
  await confirm.waitFor({ state: 'visible' });
  assert.match(await confirm.innerText(), /覆盖当前存档，重新开张/);
  await confirm.locator('.confirm-actions .btn--ghost').click();
  await sleep(380);
  assert.deepEqual(await readState(), state, '取消重开不得改动旧档');
  const priorRun = state.runId;
  await page.getByRole('button', { name: /重新开局，会先要求确认/ }).click();
  confirm = page.getByRole('dialog');
  await confirm.waitFor({ state: 'visible' });
  await confirm.getByRole('button', { name: /确认覆盖，领 130 元开店/ }).click();
  state = await waitForState((s) => s.day === 1 && s.records.length === 0, '覆盖后的新局');
  await sleep(400);
  assert.equal(state.cash, 1300);
  assert.notEqual(state.runId, priorRun);
  assert.equal(state.status, 'playing');
  assert.equal(await page.getByRole('dialog').count(), 0);
  ok('重开先确认；取消不改旧档，确认才覆盖为独立的第 1 天新局');

  console.log('5. 空店营业并真实点击走完 7 天');
  await page.locator('.btn--open-shop').click();
  zeroDialog = page.getByRole('dialog');
  await zeroDialog.waitFor({ state: 'visible' });
  await zeroDialog.getByRole('button', { name: '就空店营业' }).click();
  state = await waitForState((s) => s.pendingReceipt?.day === 1 && s.records.length === 1, '空店营业结算');
  await page.locator('.daily-result[data-tone="loss"]').waitFor();
  assert.equal(await page.locator('.daily-result strong').innerText(), '−¥59');
  await page.locator('.receipt-dialog:focus-within').waitFor();
  const emptyRecord = state.records[0];
  assert.deepEqual(
    { revenue: emptyRecord.totalRevenue, cogs: emptyRecord.totalCogs, profit: emptyRecord.profit, sold: emptyRecord.lines.reduce((sum, x) => sum + x.sold, 0) },
    { revenue: 0, cogs: 0, profit: -590, sold: 0 },
  );
  assert.equal(emptyRecord.rentPaid, 590);
  assert.equal(state.cash, 710);
  await page.keyboard.press('Escape');
  state = await waitForState((s) => s.pendingReceipt === null, '空店小票确认');
  await sleep(400);
  assert.equal(state.day, 2);
  ok('确认空店营业后销量、收入和已售成本均为 0，扣除日租 59 元、结余 71 元并推进一天');

  // 轻松难度下按固定目标补货，总计 31 个仓位，避免随机校情造成资金不足。
  await page.getByRole('button', { name: '返回首页，保留存档' }).click();
  await page.getByRole('button', { name: '轻松', exact: true }).click();
  await page.locator('.btn--hero-cta').click();
  await confirm.getByRole('button', { name: /确认覆盖，领 176 元开店/ }).click();
  state = await waitForState((s) => s.day === 1 && s.records.length === 0, '正常备货的新局');
  assert.equal(state.difficulty, 'easy');
  assert.equal(state.initialCash, 1760);
  assert.equal(state.cash, 1760);
  const plans = [
    { id: 'water', name: '矿泉水', stock: 9 },
    { id: 'lemon-tea', name: '柠檬茶', stock: 7 },
    { id: 'box-milk', name: '盒装牛奶', stock: 5 },
    { id: 'cola', name: '可乐', stock: 6 },
    { id: 'sports-drink', name: '运动饮料', stock: 4 },
  ];
  for (let day = 1; day <= 7; day += 1) {
    const before = await readState();
    assert.equal(before.day, day);
    assert.equal(before.status, 'playing');
    for (const plan of plans) {
      const qty = plan.stock - before.inventory[plan.id];
      if (qty === 0) continue;
      const row = rowOf(plan.name);
      await row.getByRole('textbox', { name: `${plan.name}进货数量，正整数件` }).fill(String(qty));
      await row.getByRole('button', { name: /确认进货/ }).click();
      await waitForState((s) => s.inventory[plan.id] === plan.stock, `第 ${day} 天 ${plan.name} 入库`);
    }
    const stocked = await readState();
    assert.ok(Object.values(stocked.inventory).some((n) => n > 0), `第 ${day} 天应有库存开业`);
    const afterSettle = await settle(day);
    assert.equal(afterSettle.pendingReceipt.rentDue, 440);
    if (day < 7) {
      assert.equal(afterSettle.status, 'playing');
      assert.equal(afterSettle.day, day + 1);
      await page.keyboard.press('Escape');
      const next = await waitForState((s) => s.day === day + 1 && s.pendingReceipt === null, `进入第 ${day + 1} 天`);
      await sleep(420);
      assert.equal(next.records.length, day);
      assert.equal(await page.evaluate(() => scrollY), 0);
    } else {
      assert.equal(afterSettle.status, 'finished');
      assert.equal(afterSettle.day, 7);
      assert.equal(afterSettle.records.length, 7);
      await page.keyboard.press('Escape');
      await page.locator('.summary-screen').waitFor({ state: 'visible' });
      await sleep(500);
      assert.equal((await readState()).pendingReceipt, null);
      assert.equal(await page.evaluate(() => scrollY), 0);
    }
  }
  ok('通过真实 UI 进货、开业、收票，完整走完第 1–7 天；第 7 天结束只可看总结');

  console.log('6. 七日总结与再开一局');
  const final = await readState();
  const total = key => final.records.reduce((sum, record) => sum + record[key], 0);
  const revenue = total('totalRevenue');
  const cogs = total('totalCogs');
  const rent = total('rentDue');
  const spoilage = total('spoilageCost');
  const profit = total('profit');
  const finalRecord = final.records[6];
  const inventory = finalRecord.lines.reduce((sum, line) => sum + line.leftover * line.cost * 10, 0);
  const assets = final.cash + inventory;
  const net = assets - finalRecord.debt;
  assert.equal(final.endReason, 'duration');
  assert.equal(final.cash, finalRecord.closingCash);
  assert.equal(finalRecord.inventoryValue, inventory);
  assert.equal(profit, revenue - cogs - rent - spoilage);
  assert.equal(net - final.initialCash, profit, '期末净资产减起始资金应等于累计利润');
  const summary = page.locator('.summary-screen');
  const dailyRows = summary.locator('.week-ledger-table tbody tr');
  await dailyRows.nth(6).waitFor();
  assert.equal(await dailyRows.count(), 7);
  assert.deepEqual(await summary.locator('.account-row strong').allInnerTexts(),
    [money(revenue), money(-cogs), money(-rent), money(-spoilage), money(profit, true)]);
  assert.deepEqual(await summary.locator('.balance-row strong').allInnerTexts(),
    [money(final.cash), money(inventory), money(assets), money(finalRecord.debt), money(net)]);
  const summaryText = await summary.innerText();
  assert.match(summaryText, /营业到期/);
  assert.match(summaryText, /账实核对/);
  assert.match(summaryText, /两边对得上/);
  assert.match(summaryText, /逐日流水账/);
  await page.screenshot({ path: `${shots}/05-summary.png` });
  await page.screenshot({ path: `${shots}/05-summary-full.png`, fullPage: true });
  await page.getByRole('button', { name: /再开一局/ }).click();
  confirm = page.getByRole('dialog');
  await confirm.waitFor({ state: 'visible' });
  assert.match(await confirm.innerText(), /覆盖当前存档，重新开张/);
  await confirm.locator('.confirm-actions .btn--ghost').click();
  await sleep(380);
  assert.equal((await readState()).status, 'finished');
  ok(`总结十项指标齐全、账实核对通过（7 日利润 ${money(profit, true)}），7 行日账；再开一局须确认`);

  console.log('7. 移动端、减少动态偏好、离线素材与控制台');
  const mobile = await isolatedPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await mobile.goto(APP_URL, { waitUntil: 'networkidle' });
  await mobile.evaluate(() => document.fonts.ready);
  await sleep(1200);
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '手机首页无横向溢出');
  await mobile.screenshot({ path: `${shots}/06-mobile-home.png`, fullPage: true });
  await mobile.getByRole('button', { name: /领 130 元，开店/ }).click();
  await mobile.locator('.game-screen').waitFor({ state: 'visible' });
  await sleep(500);
  assert.equal(await mobile.evaluate(() => scrollY), 0);
  assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, '手机经营台无横向溢出');
  const mrow = mobile.locator('.ledger-row').filter({ hasText: '矿泉水' });
  await mrow.getByRole('button', { name: /确认进货/ }).click();
  await sleep(220);
  assert.match(await mobile.locator('.ledger-feedback').innerText(), /已进货：矿泉水 × 1 件/);
  await mobile.evaluate(() => scrollTo(0, 0));
  await sleep(200);
  await mobile.screenshot({ path: `${shots}/08-mobile-dashboard.png`, fullPage: true });
  assert.equal((await readState(mobile)).inventory.water, 1);
  await mobile.context().close();
  ok('390px 手机首页与经营台无横向溢出，触屏上下文可完成进货');

  const reduced = await isolatedPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  await reduced.goto(APP_URL, { waitUntil: 'networkidle' });
  await reduced.evaluate(() => document.fonts.ready);
  await sleep(100);
  assert.equal(await reduced.locator('.hero-copy').evaluate((el) => getComputedStyle(el).animationName), 'none');
  assert.equal(await reduced.locator('.hero-art-frame').evaluate((el) => getComputedStyle(el).animationName), 'none');
  await reduced.context().close();
  ok('prefers-reduced-motion 下首页位移动画停用');

  assert.deepEqual(consoleErrors, [], `浏览器控制台不应有错误：${consoleErrors.join(' | ')}`);
  assert.deepEqual([...externalRequests], [], `不应请求外部网络资源：${[...externalRequests].join(' | ')}`);
  ok('全程浏览器 控制台 0 错误、0 外部网络请求');

  console.log(`\n浏览器验收全部通过：${checks.length} 组检查。`);
} catch (error) {
  console.error('\n浏览器验收失败：', error);
  try {
    await page.screenshot({ path: `${shots}/failure.png`, fullPage: true });
    console.error('当前 URL：', page.url());
    console.error('当前存档：', JSON.stringify(await readState(), null, 2).slice(0, 4000));
  } catch {}
  process.exitCode = 1;
} finally {
  await browser.close();
}
