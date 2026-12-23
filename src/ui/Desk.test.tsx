import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GameScreen } from './GameScreen';
import * as game from '../game/v2';
import { Warehouse } from './Warehouse';

const noop = () => {};
function renderDesk(state: game.GameState) {
  return renderToStaticMarkup(
    <GameScreen
      state={state}
      onStateChange={noop}
      onHome={noop}
      onHelp={noop}
      onRequestNewGame={noop}
      storageWarning={null}
    />,
  );
}

it('经营台显示现有库存和今天进货，清仓仍只在仓库显示', () => {
  const html = renderDesk(game.createGame('drinks', 7));
  expect(html).toContain('仓库');
  expect(html).toContain('现有库存');
  expect(html).toContain('本日已进');
  expect(html).not.toMatch(/可售上限|库存进价|七折|临期/);
  expect(html.match(/确认进货<\/span>/g)).toHaveLength(5);
  for (const label of [
    '今日校情',
    '本店需求倍率',
    '店铺总资产',
    '起始本金',
    '期望需求',
    '需求区间',
    '市场参考',
    '每件毛利',
    '今日租金',
  ])
    expect(html.replace(/<[^>]+>/g, '')).toContain(label);
});

it('次日经营台显示上日结转的现有库存', () => {
  let state = game.createGame('drinks', 0);
  state = game.updatePrice(state, 'water', 99);
  state = game.buyStock(state, 'water', 3).state;
  state = game.acknowledgeReceipt(game.settleDay(state));
  expect(state.inventory.water).toBe(3);
  const row = renderDesk(state).match(/<article class="ledger-row[^]*?<\/article>/)?.[0] ?? '';
  expect(row).toContain('现有库存');
  expect(row).toContain('>3 件<');
  expect(row).toContain('本日已进');
  expect(row).toContain('>0 件<');
});

it('仓库容量用尽后禁用数量输入和确认进货按钮', () => {
  const state = game.buyStock(game.createGame('drinks', 0), 'water', 38).state;
  const row = renderDesk(state).match(/<article class="ledger-row[^]*?<\/article>/)?.[0] ?? '';
  expect(row).toMatch(/class="qty-input"[^>]*disabled/);
  expect(row).toMatch(/class="btn btn--buy"[^>]*disabled/);
  expect(row).not.toMatch(/class="price-input"[^>]*disabled/);
  const partial = game.buyStock(game.createGame('stationery', 0), 'gel-pen', 49).state;
  const rows = renderDesk(partial).match(/<article class="ledger-row[^]*?<\/article>/g)!;
  expect(rows[0]).not.toMatch(/class="qty-input"[^>]*disabled/);
  expect(rows[1]).toMatch(/class="qty-input"[^>]*disabled/);
});

it('期望需求固定显示一位小数', () => {
  const row = renderDesk(game.createGame('drinks', 0)).match(/<article class="ledger-row[^]*?<\/article>/)?.[0] ?? '';
  expect(row).toMatch(/class="forecast-main"[^]*?<strong>12\.0 件/);
});
it.each([
  [7, 1],
  [14, 3],
  [null, 3],
] as const)('经营时长 %s，轻松书店空店六天后自救含今天还剩 %i 天', (duration, remaining) => {
  let state = game.createGame('books', 7, duration, 'easy');
  for (let i = 0; i < 6; i++) state = game.acknowledgeReceipt(game.settleDay(state));
  expect(renderDesk(state)).toContain(`自救第 1 天 · 含今天还剩 ${remaining} 天`);
});
function warehouseText(state: game.GameState) {
  return renderToStaticMarkup(<Warehouse state={state} onReturn={noop} toggle={noop} />).replace(/<[^>]+>/g, '');
}
it('仓库只给符合条件的品项显示清仓，保留批次与到期日', () => {
  const { buyStock, createGame } = game;
  const bread = buyStock(createGame('convenience', 2), 'bread', 2).state;
  const state = buyStock(bread, 'bottled-milk', 3).state;
  const text = warehouseText(state);
  expect(text.match(/七折清仓 · /g)).toHaveLength(1);
  expect(text).toContain('第 1 天进货 · 还剩 2 件 · 第 2 天到期（明天）');
  expect(text).toContain('第 1 天进货 · 还剩 3 件 · 第 3 天到期');
  expect(text).toContain('库存总成本');
  const next = game.acknowledgeReceipt(game.settleDay(game.updatePrice(state, 'bread', 99)));
  expect(warehouseText(next)).toContain('第 1 天进货 · 还剩 2 件 · 第 2 天到期（今天）');
});
it('仓库分批说明进货时间、剩余数量和是否会过期', () => {
  const stock = game.buyStock(game.createGame('stationery', 7), 'gel-pen', 15).state;
  const next = game.acknowledgeReceipt(game.settleDay(game.updatePrice(stock, 'gel-pen', 99)));
  const text = warehouseText(game.buyStock(next, 'gel-pen', 2).state);
  expect(text).toContain('第 1 天进货 · 还剩 15 件 · 不会过期');
  expect(text).toContain('第 2 天进货 · 还剩 2 件 · 不会过期');
  expect(text).toContain('暂无库存');
  expect(text).toContain('本店商品不会过期，自救期间可打七折清仓。');
  expect(text).not.toMatch(/耐储|还没备货/);
});
it('校情对本店基础客流无影响时不提示下调', () => {
  const state = game.createGame('stationery', 0);
  state.eventOrder[0] = 'rain';
  const html = renderDesk(state);
  expect(html).toContain('基础需求不变');
  expect(html).not.toContain('需求下调');
});
