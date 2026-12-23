import { expect, it } from 'vitest';
import { createGame, getRules } from './index';

it('默认标准七天，轻松档增加本金并减少租金和波动，校情与难度无关', () => {
  const game = createGame('fruit', 42, 14, 'easy');
  const standard = createGame('fruit', 42);
  expect(standard).toMatchObject({
    duration: 7,
    difficulty: 'standard',
    totals: { daysOperated: 0 },
  });
  expect(game).toMatchObject({ duration: 14, difficulty: 'easy', pendingReceipt: null });
  expect(game.eventOrder).toEqual(standard.eventOrder);
  expect(Number.isInteger(game.cash)).toBe(true);
  expect(game.cash).toBeGreaterThan(standard.cash);
  expect(getRules('fruit', 'easy').rent).toBeLessThan(getRules('fruit').rent);
  expect(getRules('fruit', 'easy').noisePercent).toBeLessThan(getRules('fruit').noisePercent);
  expect(getRules('fruit', 'hard').rent).toBeGreaterThan(getRules('fruit').rent);
  expect(getRules('fruit', 'hard').noisePercent).toBeGreaterThan(getRules('fruit').noisePercent);
});
