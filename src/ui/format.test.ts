import { expect, it } from 'vitest';
import * as money from './format';

it('七折、负利润和旧档整数元都能读到正确的金额', () => {
  expect(money.yuan(0.7)).toBe('¥0.7');
  expect(money.jiao(35)).toBe('¥3.5');
  expect(money.signedJiao(-7)).toBe('−¥0.7');
  expect(money.signedJiao(18000)).toBe('+¥1,800');
  expect(money.yuan(98)).toBe('¥98');
});
