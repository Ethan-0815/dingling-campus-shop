import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import {
  acknowledgeReceipt, buyStock, createGame, endGame, getRules, settleDay, toggleClearance, updatePrice,
  type GameState,
} from '../game/v2';
import { ReceiptDialog } from './ReceiptDialog';
import { SummaryView } from './SummaryView';

// 服务端渲染没有 document.body，跳过弹窗的 portal 和焦点管理。
vi.mock('./Modal', () => ({
  Modal: ({ children }: { children: React.ReactNode }) => children,
}));

const noop = () => {};
const text = (html: string) => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
const receipt = (state: GameState, restored = false) => renderToStaticMarkup(
  <ReceiptDialog state={state} onStateChange={noop} storageWarning={null} restored={restored} />,
);
const summary = (state: GameState) => text(renderToStaticMarkup(
  <SummaryView state={state} onNewSame={noop} onGoHome={noop} onOpenHelp={noop} />,
));
const close = (state: GameState) => acknowledgeReceipt(settleDay(state));

it('小票保留四段明细，清仓成交按角显示，抬头列净利润和打烊现金', () => {
  const stock = buyStock(createGame('convenience', 2), 'bread', 1).state;
  const page = text(receipt(settleDay(toggleClearance(updatePrice(stock, 'bread', 1), 'bread'))));
  const rent = getRules('convenience').rent / 10;
  expect(page).toContain(`净利润 −¥${rent + 2.3}打烊现金 ¥${107.7 - rent}`);
  expect(page.indexOf('打烊现金')).toBeLessThan(page.indexOf('今日卖了多少'));
  for (const label of ['清仓', '¥0.7', '已售成本', '应计租金', '报损', '柜台现金桥', '开门现金',
    '今日进货', '今日销售收入', '实付租金', '还款', '无事件需求', '事件后', '随机因子',
    '价格因子', '未备货', '上日余', '今日进', '售出', '按进价带入下一日', '收下小票']) {
    expect(page).toContain(label);
  }
});

it('到期报损标明件数和主要亏损原因，报损不再扣现金', () => {
  const stock = buyStock(createGame('convenience', 2), 'bread', 20).state;
  const page = text(receipt(settleDay(close(updatePrice(stock, 'bread', 99)))));
  expect(page).toMatch(/主要扣减.*报损\s*¥60/);
  expect(page).toMatch(/面包.*报损 20.*0 件/);
  expect(page).toMatch(/打烊现金\s*¥0/);
});

it('自救分列欠租和赊购还款，未还金额和剩余期限按打烊后显示', () => {
  const rescue = close({ ...createGame('drinks', 2), cash: getRules('drinks').rent - 30 });
  const credit = buyStock(rescue, 'water', 3, true).state;
  const page = text(receipt(settleDay(updatePrice(credit, 'water', 1))));
  expect(page).toMatch(/未还欠款\s*¥6.*剩余 2 天/);
  expect(page).toMatch(/还欠租\s*¥3.*还赊购本金\s*¥0/);
  expect(page).toMatch(/赊购进货\s*¥6/);
});

it('盈利提示最佳商品，所有成就可查，恢复小票只保留静态印章', () => {
  const state = settleDay(buyStock({ ...createGame('drinks', 2), rescueDay: 1 }, 'water', 1).state);
  state.pendingReceipt!.achievements = ['comeback', 'no-spoilage', 'precise-order', 'opening-day', 'record-profit'];
  const html = receipt(state);
  expect(text(html)).toMatch(/最佳商品.*矿泉水.*毛利.*¥1/);
  for (const award of ['起死回生', '零损耗', '精准备货', '开门红', '生意兴隆']) {
    expect(text(html)).toContain(award);
  }
  expect(html.match(/class="receipt-stamp[ "]/g)).toHaveLength(1);
  expect(html).toContain('data-achievement="comeback"');
  expect(receipt(state, true)).toContain('data-restored="true"');
});

it('破产先看最终小票，总账核对净资产并正确显示欠款和实际天数', () => {
  let state = createGame('drinks', 2, 30);
  while (state.status === 'playing') state = settleDay(acknowledgeReceipt(state));
  expect(text(receipt(state))).toMatch(/破产.*收下最终小票，看总账/);
  const page = summary(acknowledgeReceipt(state));
  expect(page).toMatch(/实际营业 6 天.*破产/);
  const rent = getRules('drinks').rent * 3 / 10;
  expect(page).toContain(`累计租金−¥${rent}`);
  expect(page).toContain('累计报损');
  expect(page).toContain(`未偿欠款¥${rent - 130}期末净资产−¥${rent - 130}`);
  expect(page).toContain('两边对得上');
  state.totals.totalRent -= 1;
  expect(summary(state)).toMatch(/账实不符.*差额.*¥0.1/);
  expect(summary(state)).not.toContain('两边对得上');
});

it('无限局开业前主动结束，没有虚构流水，保留期末采购', () => {
  const page = summary(endGame(buyStock(createGame('drinks', 1, null), 'water', 3).state));
  expect(page).toMatch(/实际营业 0 天.*主动/);
  expect(page).toMatch(/期末现金¥124.*期末库存估值.*¥6.*两边对得上/);
  expect(page).toContain('尚未营业');
});

const reason = (s: GameState) => receipt(settleDay(s)).match(/<p class="receipt-reason">([^<]*)<\/p>/)?.[1] ?? '';
it('小票一句话说明高价滞销，不把校情变化当成降价能多卖的件数', () => {
  const stock = buyStock(createGame('drinks', 2), 'water', 8).state;
  expect(reason(updatePrice(stock, 'water', 99))).toMatch(/矿泉水.*售价.*一件也没卖出/);
});
it('解释已备货商品的缺货与租金，不拿未进货的商品凑数', () => {
  const s = createGame('drinks', 2);
  expect(reason(buyStock(s, 'water', 1).state)).toMatch(/矿泉水.*缺货.*11 件.*租金/);
  expect(reason(s)).toMatch(/没备货.*租金.*¥59/);
  expect(reason(buyStock(s, 'water', 20).state)).toMatch(/毛利 ¥12.*租金 ¥59/);
});
it('盈利时解释校情给实际成交带来的帮助', () => {
  const s = createGame('drinks', 2, 7, 'easy');
  s.eventOrder[0] = 'sports-meet';
  const stock = buyStock(s, 'sports-drink', 18).state;
  expect(reason(stock)).toMatch(/运动会.*运动饮料.*多卖.*件/);
});
