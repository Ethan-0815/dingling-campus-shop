import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { acknowledgeReceipt, createGame, settleDay } from '../game';
import { SummaryView } from './SummaryView';

it.each([
  ['profit', 500],
  ['totalRevenue', 500],
] as const)('04 七天空店的 %s 错记 500 元时应显示差额并撤下成功提示', (field, amount) => {
  let state = createGame('drinks', 0);
  for (let day = 1; day <= 7; day++) state = acknowledgeReceipt(settleDay(state));
  const render = () => renderToStaticMarkup(
    <SummaryView state={state} onNewSame={() => {}} onGoHome={() => {}} onOpenHelp={() => {}} />,
  ).replace(/<[^>]+>/g, '');
  expect(render()).toContain('两边对得上');
  state.records[0][field] = amount;
  const text = render();
  expect(text).not.toMatch(/两边对得上|相等|正好等于|账目两清|一笔不差/);
  expect(text).toMatch(/差额[^。]*¥500/);
  expect(text).toMatch(/期末总资产 ¥100 − 起始资金 ¥100 = ¥0/);
});
