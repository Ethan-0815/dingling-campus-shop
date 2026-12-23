import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const executablePath = process.env.CHROME_PATH ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
const browser = await chromium.launch({ executablePath });
const server = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null } });
const failures = [];
const sizes = [[1280,720],[1440,900],[1796,1077],[1920,1080],[1101,825],[1024,768],[960,720],[959,720],[1024,1366],[768,1024],[390,844],[320,700],[960,960],[1536,864],[1366,768],[1600,900],[1759,990],[1760,990],[2560,1440]];
try {
  await server.listen();
  const page = await browser.newPage({ locale: 'zh-CN', reducedMotion: 'reduce' });
  page.on('pageerror', e => failures.push(e.message));
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator('.start-screen').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const motion = selector => page.locator(selector).first().evaluate(el => {
    const style = getComputedStyle(el);
    return [style.animationName, style.transitionDuration, style.transform];
  });
  const goods = '.window-goods[data-visible="true"]';
  if ((await motion(goods))[2] !== 'none') failures.push('减少动态仍有橱窗位移');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.getByRole('radio', {name:/饮品店/}).press('ArrowRight');
  if ((await motion(goods))[1] !== '0s') failures.push('键盘换店仍有过渡');
  await page.getByRole('radio', {name:/饮品店/}).click();
  if ((await motion(goods))[1] === '0s') failures.push('鼠标换店无反馈');
  await page.emulateMedia({reducedMotion:'reduce'});
  async function inspect(view, variant = '') {
    const only = process.env.WIDTH;
    for (const [width, height] of sizes) {
      if (only && !only.split(',').includes(String(width))) continue;
      await page.setViewportSize({ width, height });
      await page.evaluate(() => window.scrollTo(0, 0));
      const issues = await page.evaluate(({ view, wide }) => {
        const problems = [];
        const box = s => document.querySelector(s).getBoundingClientRect();
        function split(a,b) {
          const first = box(a), second = box(b);
          if (wide ? first.right > second.left + 1 : first.bottom > second.top + 1) {
            problems.push(a + (wide ? ' 应在左侧' : ' 应在上方'));
          }
        }
        if (view === 'home') split('.hero-art', '.store-picker');
        if (view === 'help' && wide) split('.manual-flow','.manual-events-table');
        if (view === 'help') {
          const wrap = document.querySelector('.manual-table-wrap');
          if (wrap.scrollWidth > wrap.clientWidth + 1) problems.push('事件表需要横滚');
          const luminance = color => color.match(/\d+/g).slice(0,3).reduce((acc, v, i) => {
            const x = Number(v)/255;
            return acc + [.2126,.7152,.0722][i] * (x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
          }, 0);
          for (const th of wrap.querySelectorAll('thead th')) {
            const ink = luminance(getComputedStyle(th.firstElementChild || th).color);
            const paper = luminance(getComputedStyle(th).backgroundColor);
            if ((Math.max(ink,paper)+.05)/(Math.min(ink,paper)+.05) < 4.5) problems.push(th.innerText + ' 表头对比度不足');
          }
        }
        if (view === 'desk') {
          if (wide) {
            const aligned = (a,b,label) => {
              if (Math.abs(a-b) > 1) problems.push(label + ' 偏差 ' + Math.round(a-b) + 'px');
            };
            aligned(box('.game-brand').left,box('.event-ticket').left,'页头左边');
            aligned(box('.game-nav').right,box('.ledger-row:last-of-type').right,'页头右边');
            aligned(box('.event-ticket').top,box('.ledger-row').top,'校情和首排顶部');
            aligned(box('.btn--open-shop').bottom,box('.ledger-row').bottom,'营业按钮和首排底部');
            const cards = [...document.querySelectorAll('article.ledger-row')];
            const rows = innerWidth >= 1760 ? [cards] : [cards.slice(0,3),cards.slice(3)];
            for (const row of rows) {
              const rects = row.map(el => el.getBoundingClientRect());
              aligned(rects[0].left,box('.ledger-row').left,'货架左边');
              aligned(rects.at(-1).right,box('.game-nav').right,'货架右边');
              for (const [i, card] of rects.entries()) {
                aligned(card.width,rects[0].width,'同行等宽');
                aligned(card.top,rects[0].top,'同行顶部');
                aligned(card.bottom,rects[0].bottom,'同行底部');
                if (i && card.left < rects[i-1].right) problems.push('同行卡片重叠');
              }
              for (const selector of ['.price-control','.buy-line','.btn--buy']) {
                const tops = row.map(card => card.querySelector(selector).getBoundingClientRect().top);
                if (Math.max(...tops)-Math.min(...tops) > 1) problems.push(selector+' 同行控件错位');
              }
              for (const card of row) {
                const buy = getComputedStyle(card.querySelector('.btn--buy'));
                const copy = getComputedStyle(card.querySelector('.buy-copy'));
                if (buy.alignItems !== 'center' || copy.alignItems !== 'baseline') {
                  problems.push('进货金额未与按钮文案基线对齐');
                }
              }
            }
            if (rows.length > 1 && cards[3].getBoundingClientRect().top < box('.ledger-row').bottom) problems.push('第二排重叠');
          } else {
            for (const card of document.querySelectorAll('.ledger-row')) {
              const rect = selector => card.querySelector(selector).getBoundingClientRect();
              const price = rect('.price-input-wrap'), qty = rect('.qty-input-wrap');
              if (price.right >= qty.left || Math.abs(price.top-qty.top) > 1) problems.push('售价与进货未并排');
              if (rect('.price-control .stepper-btn').width < 40 || rect('.buy-line .stepper-btn').width < 40) {
                problems.push('手机步进按钮触控面积不足');
              }
              if (rect('.forecast').height > 40) problems.push('需求不是一行');
              if (rect('.price-note').height) problems.push('仍显示重复售价说明');
              if (!card.querySelector('.is-short') && card.getBoundingClientRect().height > 265) problems.push('手机商品卡过高');
              if (Math.min(price.width,qty.width) < 40) problems.push('输入框过窄');
            }
          }
          split('.counter-board',wide ? '.ledger-row' : '.ledger');
          split('article.ledger-row:first-of-type','article.ledger-row:nth-of-type(2)');
          if (document.querySelectorAll('article.ledger-row').length !== 5) problems.push('货架缺商品');
          if (wide && box('.btn--open-shop').right > box('.ledger-row').left) problems.push('营业按钮位置');
        }
        if (view === 'receipt' || view === 'final') {
          split('.receipt-sales-table','.effect-lines');
          if (box('.receipt-subtitle').bottom > box('.receipt-header').bottom ||
              box('.receipt-event-card').bottom > box('.receipt-header').bottom) problems.push('小票抬头被裁切');
        }
        if (view === 'saved') split('.hero-art','.store-picker');
        if (view === 'summary') split('.final-ledger','.week-ledger-table');
        const main = document.querySelector('main');
        if (wide && main.clientWidth < innerWidth * .92) problems.push('主区域未铺满');
        if (document.documentElement.scrollWidth > innerWidth) problems.push('页面溢出');
        const scope = document.querySelector('[role=dialog]') || main;
        for (const el of scope.querySelectorAll('button,input,h1,h2,h3,.ticket-good,.forecast,.price-control,.buy-line,table')) {
          const rect = el.getBoundingClientRect();
          if (!rect.width) continue;
          if (rect.left < -1 || rect.right > innerWidth + 1) problems.push(el.className + ' 超出屏幕');
          if (wide && el.matches('.btn--hero-cta,.ledger-row:first-of-type .btn--buy,.btn--open-shop,.receipt-ack,.summary-action-primary') &&
              (rect.top < 0 || rect.bottom > innerHeight)) problems.push(el.className + ' 不在首屏');
        }
        return problems;
      }, { view, wide: width >= 960 && width >= height });
      if (process.env.SHOTS) await page.screenshot({
        path: join(process.env.SHOTS, view + variant + width + 'x' + height + '.png'), fullPage: !['receipt','final','help'].includes(view),
        animations: 'disabled',
      });
      if (issues.length) failures.push([view, width, height, issues.join(' | ')]);
    }
  }
  await inspect('home');
  await page.locator('.btn--help').click();
  await page.locator('.manual-flow').waitFor();
  await inspect('help');
  await page.keyboard.press('Escape');
  await page.locator('.help-dialog').waitFor({state:'detached'});
  await page.locator('.btn--hero-cta').click();
  await page.locator('.game-screen').waitFor();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('.btn--buy').first().click();
  if ((await motion('.ledger-row .product-cell > svg'))[0] === 'none') failures.push('进货无商品反馈');
  await page.emulateMedia({reducedMotion:'reduce'});
  if ((await motion('.ledger-row .product-cell > svg'))[0] !== 'none') failures.push('减少动态仍有进货动画');
  await inspect('desk');
  const price = page.locator('.price-input').first();
  await price.fill('1');
  await price.press('Enter');
  await page.locator('.qty-input').first().fill('99');
  await inspect('desk','Short');
  await page.locator('.qty-input').first().fill('1');
  await price.fill('3');
  await price.press('Enter');
  await page.locator('.depot-link').click();
  await inspect('warehouse');
  await page.getByText('返回经营台').click();
  await page.locator('.btn--open-shop').click();
  await page.locator('.receipt-ack').waitFor();
  await inspect('receipt');
  await page.locator('[data-saved=true]').waitFor({state:'attached'});
  await page.evaluate(async () => {
    const g=await import('/src/game/v2/index.ts');
    const slot=await (await import('/src/ui/storageV2.ts')).openSaveSlotV2();
    let current=await slot.start(slot.identity,g.createGame('drinks',42,7,'easy'));
    async function commit(action){
      current=await slot.commit(current.saved,action);
      if(!current.ok) throw Error(current.issue);
    }
    for(let day=1;day<=7;day++){
      const s=current.saved.state;
      for(const p of g.getStore('drinks').products){
        const quantity=Math.min(6-s.inventory[p.id],g.getMaxPurchase(current.saved.state,p.id));
        if(quantity>0) await commit({type:'buy',productId:p.id,quantity});
      }
      await commit({type:'settle'});
      if(current.saved.state.status!=='playing' || day===7) break;
      await commit({type:'acknowledge',day});
    }
    if(current.saved.state.pendingReceipt.day!==7) throw Error('未到达第七天');
  });
  await page.reload();
  await page.locator('.receipt-ack').waitFor();
  await inspect('final');
  await page.locator('.receipt-ack').click();
  await page.locator('.summary-screen').waitFor();
  await page.emulateMedia({reducedMotion:'no-preference'});
  if ((await motion('.summary-seal-block'))[0] === 'none') failures.push('完成七日未落印');
  await page.emulateMedia({reducedMotion:'reduce'});
  if ((await motion('.summary-seal-block'))[0] !== 'none') failures.push('减少动态仍有落印动画');
  await inspect('summary');
  await page.locator('.summary-action-secondary').click();
  await page.locator('.saved-docket').waitFor();
  await inspect('saved');
  console.log('布局异常', failures);
  assert.equal(failures.length, 0);
} finally {
  await server.close();
  await browser.close();
}
