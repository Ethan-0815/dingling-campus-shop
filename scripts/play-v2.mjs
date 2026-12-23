import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const key = 'dingling-shop.save.v1';
let browser, server;
before(async () => {
  const executablePath =
    process.env.CHROME_PATH ??
    [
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

test('选择无限经营，进货后往返仓库不丢草稿，清仓价格联动，小票刷新后只记一次', async (t) => {
  const page = await setup(t);
  await page.getByRole('radio', { name: /便利店/ }).click();
  await page.getByRole('button', { name: /无限经营/ }).click();
  await page.locator('.btn--hero-cta').click();
  await page.locator('.btn--buy').first().click();
  const q = page.locator('.qty-input').first();
  await q.fill('4');
  await page.locator('.near-link').click();
  const back = page.getByRole('button', { name: '返回经营台' });
  await back.hover();
  const contrast = await back.evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((animation) => animation.finished));
    const luminance = (color) => color.match(/[\d.]+/g).slice(0, 3).reduce((sum, value, index) => {
      const channel = Number(value) / 255;
      return sum + [0.2126, 0.7152, 0.0722][index] *
        (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    }, 0);
    const { color, backgroundColor } = getComputedStyle(el);
    const fg = luminance(color), bg = luminance(backgroundColor);
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
  });
  assert.ok(contrast >= 4.5, '仓库返回经营台按钮悬浮时对比度不足');
  assert.match(await page.locator('.urgent-lot').first().innerText(), /第 1 天进货 · 还剩 1 件 · 第 2 天到期（明天）/);
  await page.locator('.lot-sale').first().click();
  await page.getByText('返回经营台').click();
  assert.equal(await q.inputValue(), '4');
  await page.locator('.price-input').first().fill('1');
  await page.getByText('仓库', { exact: true }).click();
  assert.match(await page.locator('.lot-sale').first().innerText(), /取消清仓.*0.7/);
  await page.getByText('返回经营台').click();
  await page.locator('.btn--open-shop').click();
  const receipt = page.locator('.receipt-dialog');
  await receipt.waitFor();
  const first = await receipt.innerText();
  for (const label of [
    '净利润',
    '打烊现金',
    '租金',
    '报损',
    '还款',
    '事件后',
    '上日余',
    '已售成本',
    '清仓',
    '0.7',
  ])
    assert.ok(first.includes(label), label);
  await page.locator('[data-saved=true]').waitFor({ state: 'attached' });
  await page.reload();
  assert.equal(await receipt.innerText(), first);
  await page.locator('.receipt-ack').click();
  await page.getByText('结束无限经营').click();
  await page.getByText('确认结束', { exact: true }).click();
  const summary = await page.locator('.summary-screen').innerText();
  for (const label of ['主动', '净资产', '报损', '两边对得上']) assert.ok(summary.includes(label), label);
  assert.equal(await page.locator('.week-ledger-table tbody tr').count(), 1);
});
test('旧档只读并保留待收小票，开新局不覆盖旧键', async (t) => {
  const page = await setup(t);
  const raw = await page.evaluate(async (key) => {
    const g = await import('/src/game/index.ts');
    const v = JSON.stringify(g.settleDay(g.createGame('drinks', 2)));
    localStorage.setItem(key, v);
    return v;
  }, key);
  await page.reload();
  await page.getByText(/查看旧账/).click();
  assert.match(await page.locator('.legacy-book').innerText(), /待收小票/);
  await page.getByText('回首页', { exact: true }).click();
  await page.locator('.btn--hero-cta').click();
  await page.locator('.game-screen').waitFor();
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), key), raw);
});
async function closeDay(page, empty = false) {
  await page.locator('.btn--open-shop').click();
  if (empty) await page.getByText('就空店营业', { exact: true }).click();
  await page.locator('.receipt-ack').click();
  await page.locator('.receipt-ack').waitFor({ state: 'detached' });
}

async function startRescue(page) {
  await page.locator('.btn--hero-cta').click();
  for (let i = 0; i < 3; i++) await closeDay(page, true);
  assert.match(await page.locator('.debt-note').innerText(), /自救第 1 天/);
}

for (const [action, repeat] of [
  ['按 Enter', (page) => page.keyboard.press('Enter')],
  ['收到冒泡点击', (_, confirm) => confirm.dispatchEvent('click', { bubbles: true })],
]) {
  test(`确认赊购后弹框退场时${action}，刷新前后都只进一件`, async (t) => {
    const page = await setup(t);
    await startRescue(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const water = page.locator('.ledger-row').filter({ hasText: '矿泉水' });
    await water.locator('.btn--buy').click();
    const confirm = page.getByText('确认赊购', { exact: true });
    await confirm.click();
    await repeat(page, confirm);
    await page.locator('[data-modal-root]').waitFor({ state: 'detached' });
    await page.locator('[data-saved=true]').waitFor({ state: 'attached' });
    assert.match(await water.innerText(), /本日已进\s*1 件/);
    await page.reload();
    assert.match(await water.innerText(), /本日已进\s*1 件/);
  });
}

test('自救赊购须确认，当天可分笔，仓库可清仓耐储货且第三天仍欠款会破产', async (t) => {
  const page = await setup(t);
  await startRescue(page);
  await page.locator('.price-input').first().fill('99');
  const buy = page.locator('.btn--buy').first();
  await buy.click();
  await page.getByText('取消', { exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  assert.match(await page.locator('.ledger-row').first().innerText(), /本日已进\s*0/);
  for (let i = 0; i < 2; i++) {
    await buy.click();
    await page.getByText('确认赊购', { exact: true }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
  }
  await page.locator('[data-saved=true]').waitFor({ state: 'attached' });
  await page.reload();
  await page.locator('.depot-link').click();
  assert.match(await page.locator('.lot-sale').innerText(), /2 件/);
  await page.locator('.lot-sale').click();
  await page.getByText('返回经营台').click();
  await closeDay(page);
  assert.equal(await page.getByText('紧急进货', { exact: true }).count(), 0);
  await closeDay(page);
  await closeDay(page);
  assert.match(await page.locator('.summary-screen').innerText(), /破产/);
});
test('减少动态下键盘收票立即交还焦点，不被隐藏的弹层拦截', async (t) => {
  const page = await setup(t);
  await page.locator('.btn--hero-cta').click();
  await page.locator('.btn--buy').first().click();
  await page.locator('.btn--open-shop').click();
  await page.locator('.receipt-ack').waitFor();
  await page.locator('.receipt-ack').press('Enter');
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.equal(await page.locator('#root').evaluate((root) => root.inert), false);
});

test('打烊全屏显示当日亏损，两秒后自动转入同一笔小票，刷新不重播', async t => {
  const page = await setup(t);
  await page.setViewportSize({ width: 1101, height: 825 });
  await page.locator('.btn--hero-cta').click();
  await page.locator('.btn--buy').first().click();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const start = Date.now();
  await page.locator('.btn--open-shop').click();
  const result = page.locator('.daily-result');
  await result.waitFor({ timeout: 1300 });
  assert.deepEqual(await result.evaluate(el => [el.offsetWidth, el.offsetHeight]), [1101, 825]);
  if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/loss.png'});
  assert.match(await result.innerText(), /今日亏损/);
  assert.match(await result.locator('h2').innerText(), /今日亏损/);
  assert.equal(await result.locator('.confetti').count(), 0);
  assert.equal(await page.locator('.receipt-dialog').count(), 0);
  const amount = await result.locator('strong').innerText();
  assert.match(amount, /^−¥/);
  await page.locator('.receipt-dialog:focus-within').waitFor({timeout: 3300});
  assert.ok(Date.now() - start >= 1900);
  assert.equal(await page.locator('.receipt-totals strong').first().innerText(), amount);
  await page.reload();
  await page.locator('.receipt-dialog').waitFor({timeout: 1500});
  assert.equal(await result.count(), 0);
});

test('自救日持平不撒花，盈利撒花，跳过只打开小票', async t => {
  const page = await setup(t);
  await startRescue(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('.btn--open-shop').click();
  await page.getByText('就空店营业', {exact:true}).click();
  const result = page.locator('.daily-result');
  await result.waitFor({timeout: 1500});
  assert.match(await result.innerText(), /今日持平/);
  assert.equal(await result.locator('.confetti').count(), 0);
  await page.keyboard.press('Escape');
  await page.locator('.receipt-ack').click();
  await page.locator('.receipt-ack').waitFor({state:'detached'});
  await page.locator('.btn--buy').first().click();
  await page.getByText('确认赊购', {exact:true}).click();
  await page.locator('.btn--open-shop').click();
  await result.locator('.confetti').waitFor({timeout:1500});
  assert.deepEqual(await result.evaluate(el => [el.offsetWidth, el.offsetHeight]), [390, 844]);
  if (process.env.SHOTS) await page.screenshot({path: process.env.SHOTS + '/profit.png'});
  assert.match(await result.innerText(), /今日盈利/);
  const value = await result.locator('strong').innerText();
  assert.match(value, /^\+¥/);
  await result.click();
  await page.locator('.receipt-dialog:focus-within').waitFor({timeout:1000});
  assert.equal(await page.locator('.receipt-totals strong').first().innerText(), value);
});
