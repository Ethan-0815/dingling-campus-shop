import { expect, it } from 'vitest';
import { acknowledgeReceipt, buyStock, createGame, settleDay, updatePrice } from '../game';
import type { GameState } from '../game';
import { isGameState } from './storage';

const fresh = () => createGame('drinks', 0);
const pending = () => settleDay(fresh());

it.each<[string, () => GameState, (state: GameState) => void]>([
  ['首日现金与进货不符', fresh, s => { s.cash = 7; }],
  ['进货超过库存及本金', fresh, s => { s.purchasedToday.water = 51; }],
  ['事件顺序与种子不符', fresh, s => { s.eventOrder.reverse(); }],
  ['非本店商品有库存', fresh, s => { s.inventory.chips = 1; }],
  ['待收票时已进货', pending, s => {
    s.purchasedToday.water = 1;
    s.inventory.water = 1;
    s.cash = 98;
  }],
  ['历史利润与收支不符', pending, s => { s.records[0].profit = 500; }],
  ['空店超卖', pending, s => { s.records[0].lines[0].sold = 20; }],
  ['历史销量为负且非整数', pending, s => { s.records[0].lines[0].sold = -1.5; }],
  ['历史售价越界', pending, s => { s.records[0].lines[0].price = 0; }],
  ['跨日库存凭空增加', () => acknowledgeReceipt(pending()), s => { s.inventory.water = 1; }],
])('03 拒绝矛盾存档：%s', (_, setup, corrupt) => {
  const state = setup();
  expect(isGameState(state)).toBe(true);
  corrupt(state);
  expect(isGameState(state)).toBe(false);
});

it('03 允许合法亏损、追加进货和最终待收票，拒绝期末现金误差', () => {
  let state = fresh();
  for (let day = 1; day <= 7; day++) {
    state = updatePrice(state, 'water', 1);
    state = buyStock(state, 'water', 1).state;
    state = buyStock(state, 'water', 1).state;
    expect(isGameState(state)).toBe(true);
    state = settleDay(state);
    expect(isGameState(JSON.parse(JSON.stringify(state)))).toBe(true);
    state = acknowledgeReceipt(state);
    expect(isGameState(state)).toBe(true);
  }
  expect(state.cash).toBe(86);
  expect(isGameState({ ...state, cash: 87 })).toBe(false);
});
