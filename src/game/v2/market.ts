import { createSeededRandom } from '../rng';
import { getProduct, getRules, STORES } from './catalog';
import { getEvent } from './events';
import type { GameState, ProductConfig, ProductId, EventConfig, DemandForecast } from './contract';

export const MIN_PRICE = 1,
  MAX_PRICE = 99;
export function assertPrice(price: number) {
  if (!Number.isInteger(price) || price < MIN_PRICE || price > MAX_PRICE)
    throw new RangeError('售价须为 1～99 整数元。');
}
export function ownedProduct(state: GameState, id: ProductId) {
  const product = getProduct(id);
  if (product.storeId !== state.storeId) throw new RangeError('该商品不属于当前店铺。');
  return product;
}
export function getCurrentEvent(state: GameState) {
  return getEvent(state.eventOrder[(state.day - 1) % 7]);
}
export function getEventMultiplier(state: GameState) {
  return getCurrentEvent(state).impacts[state.storeId];
}

function market(product: ProductConfig, event?: EventConfig) {
  const { id, storeId, suggestedPrice, maxPrice, baseDemand } = product;
  const impact = event?.impacts[storeId] ?? 1;
  const multiplier = (event?.productPrice?.[id] ?? 1) * Math.sqrt(impact);
  return {
    marketPrice: Math.round(suggestedPrice * multiplier * 10) / 10,
    ceiling: Math.round(maxPrice * multiplier * 10) / 10,
    demand: baseDemand * impact * (event?.productDemand?.[id] ?? 1),
  };
}

function response(product: ProductConfig, m: ReturnType<typeof market>, price: number) {
  const willingness = (m.ceiling - price) / (m.ceiling - m.marketPrice);
  return Math.min(3, Math.max(0, willingness) ** product.priceElasticity);
}
export function computePriceFactor(
  product: ProductConfig | ProductId,
  price: number,
  event?: EventConfig,
) {
  assertPrice(price);
  const item = typeof product === 'string' ? getProduct(product) : product;
  return response(item, market(item, event), price);
}
export function getDemandForecast(
  state: GameState,
  id: ProductId,
  price = state.prices[id],
): DemandForecast {
  assertPrice(price);
  const item = ownedProduct(state, id);
  const m = market(item, getCurrentEvent(state));
  const priceFactor = response(item, m, price);
  const expectedDemand = m.demand * priceFactor;
  const { noisePercent } = getRules(state.storeId, state.difficulty);
  return {
    marketPrice: m.marketPrice,
    priceFactor,
    expectedDemand,
    minDemand: Math.floor((expectedDemand * (100 - noisePercent)) / 100),
    maxDemand: Math.ceil((expectedDemand * (100 + noisePercent)) / 100),
  };
}

// 每个商品在同一天固定两次抽样。对照与两档售价复用抽值，操作顺序不会改变客流。
const salts = Object.fromEntries(
  STORES.flatMap((s) => s.products).map((p, i) => [p.id, Math.imul(i + 1, 0x9e3779b9)]),
);
export function resolveDemand(
  state: GameState,
  item: ProductConfig,
  event: EventConfig,
  clearancePrice: number | null,
) {
  const { id } = item;
  const random = createSeededRandom(state.seed ^ Math.imul(state.day, 0x85ebca6b) ^ salts[id]);
  const spread = getRules(state.storeId, state.difficulty).noisePercent;
  const noisePercent = 100 - spread + Math.floor(random() * (spread * 2 + 1));
  const draw = random();
  const m = market(item, event);
  const price = state.prices[id];
  const priceFactor = response(item, m, price);
  const baseline = market(item);
  const rounded = (expected: number) => {
    const raw = (expected * noisePercent) / 100;
    const floor = Math.floor(raw);
    return floor + Number(draw < raw - floor);
  };
  return {
    marketPrice: m.marketPrice,
    priceFactor,
    noisePercent,
    noEventDemand: rounded(baseline.demand * response(item, baseline, price)),
    demand: rounded(m.demand * priceFactor),
    clearanceDemand:
      clearancePrice === null ? 0 : rounded(m.demand * response(item, m, clearancePrice)),
  };
}
