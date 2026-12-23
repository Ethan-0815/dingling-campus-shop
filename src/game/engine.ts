import type {
  BuyResult,
  DayProductLine,
  DayRecord,
  DemandForecast,
  EventConfig,
  GameState,
  GameSummary,
  ProductConfig,
  ProductId,
  StoreId,
} from './contract';
import { getProduct, getStore, STORES } from './catalog';
import { EVENTS, getEvent } from './events';
import { getNoisePercent, normalizeSeed, shuffleWithSeed } from './rng';

export const INITIAL_CASH = 100;
export const TOTAL_DAYS = 7;
export const MIN_PRICE = 1;
export const MAX_PRICE = 99;

/** 价格需求弹性指数：价格因子 = min(3, (建议价 / 实际售价) ^ 1.8)。 */
export const PRICE_ELASTICITY = 1.8;
export const MAX_PRICE_FACTOR = 3;

function buildProductNumbers(
  valueFor: (product: ProductConfig, storeId: StoreId) => number,
): Record<ProductId, number> {
  const values = {} as Record<ProductId, number>;
  for (const store of STORES) {
    for (const product of store.products) {
      values[product.id] = valueFor(product, store.id);
    }
  }
  return values;
}

function zeroProductNumbers(): Record<ProductId, number> {
  return buildProductNumbers(() => 0);
}

function ownedProduct(state: GameState, productId: ProductId): ProductConfig {
  const product = getProduct(productId);
  if (product.storeId !== state.storeId) {
    throw new RangeError(`商品「${product.name}」不属于当前经营的店铺。`);
  }
  return product;
}

function assertCanEdit(state: GameState, action: string): void {
  if (state.status !== 'playing' || state.pendingReceipt !== null) {
    throw new Error(`${action}失败：仅营业中且已确认上一日小票时可以操作。`);
  }
}

/** 正数最终四舍五入；Math.round 对正数的 .5 采用进位。 */
function roundDemand(raw: number): number {
  return Math.max(0, Math.round(raw));
}

/**
 * 支持直接传 ProductConfig（推荐给 UI）或商品 id，二者结果完全一致。
 * 只有 1–99 的整数售价有定义。
 */
export function computePriceFactor(product: ProductConfig | ProductId, price: number): number {
  const config = typeof product === 'string' ? getProduct(product) : product;
  if (!Number.isInteger(price) || price < MIN_PRICE || price > MAX_PRICE) {
    throw new RangeError(`售价必须是 ${MIN_PRICE}–${MAX_PRICE} 的整数元。`);
  }
  return Math.min(MAX_PRICE_FACTOR, (config.suggestedPrice / price) ** PRICE_ELASTICITY);
}

/**
 * 创建一局的唯一入口。事件顺序只由归一化后的 seed 决定；全程无外部状态。
 */
export function createGame(storeId: StoreId, seed: number): GameState {
  const store = getStore(storeId);
  const normalizedSeed = normalizeSeed(seed);
  const eventIds = EVENTS.map((event) => event.id);
  const eventOrder = shuffleWithSeed(eventIds, normalizedSeed).slice(0, TOTAL_DAYS);

  return {
    version: 1,
    storeId: store.id,
    seed: normalizedSeed,
    day: 1,
    cash: INITIAL_CASH,
    prices: buildProductNumbers((product, productStoreId) =>
      productStoreId === store.id ? product.suggestedPrice : 0,
    ),
    inventory: zeroProductNumbers(),
    purchasedToday: zeroProductNumbers(),
    eventOrder,
    status: 'playing',
    records: [],
    pendingReceipt: null,
  };
}

/**
 * 修改当前营业日、当前店铺某个商品的售价。
 * 不修改入参；已结算待确认、已结束、非本店商品或非法价格均抛错。
 */
export function updatePrice(state: GameState, productId: ProductId, price: number): GameState {
  assertCanEdit(state, '修改售价');
  if (!Number.isInteger(price) || price < MIN_PRICE || price > MAX_PRICE) {
    throw new RangeError(`售价必须是 ${MIN_PRICE}–${MAX_PRICE} 的整数元。`);
  }
  ownedProduct(state, productId);
  return {
    ...state,
    prices: {
      ...state.prices,
      [productId]: price,
    },
  };
}

/**
 * 追加进货：成功时立即扣现金、加库存并累计今日进货量。
 * 所有失败分支都原样返回入参 state，不产生任何改动。
 */
export function buyStock(state: GameState, productId: ProductId, quantity: number): BuyResult {
  if (state.status !== 'playing' || state.pendingReceipt !== null) {
    return { ok: false, reason: 'locked', state };
  }
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    return { ok: false, reason: 'invalid-quantity', state };
  }
  const product = ownedProduct(state, productId);
  const cost = product.cost * quantity;
  if (cost > state.cash) {
    return { ok: false, reason: 'insufficient-cash', state };
  }
  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - cost,
      inventory: {
        ...state.inventory,
        [productId]: state.inventory[productId] + quantity,
      },
      purchasedToday: {
        ...state.purchasedToday,
        [productId]: state.purchasedToday[productId] + quantity,
      },
    },
  };
}

/** 当前营业日的事件；第 7 天结算后仍指向第 7 天的事件。 */
export function getCurrentEvent(state: GameState): EventConfig {
  const eventId = state.eventOrder[state.day - 1];
  if (eventId === undefined) {
    throw new Error(`当前营业日 ${state.day} 没有对应的事件。`);
  }
  return getEvent(eventId);
}

/** 当前营业日事件对当前店铺全部商品的合并需求倍率。 */
export function getEventMultiplier(state: GameState): number {
  const event = getCurrentEvent(state);
  return event.impacts[state.storeId];
}

/**
 * 用当前售价与当前事件计算“建议随机因子”的期望需求和 90%–110% 端点。
 * 只作决策参考，不与库存取小；实际扰动由 seed/day/product 唯一确定。
 */
export function getDemandForecast(state: GameState, productId: ProductId): DemandForecast {
  const product = ownedProduct(state, productId);
  const priceFactor = computePriceFactor(product, state.prices[productId]);
  const eventMultiplier = getEventMultiplier(state);
  const scale = product.baseDemand * priceFactor * eventMultiplier;
  return {
    priceFactor,
    expectedDemand: roundDemand(scale),
    minDemand: roundDemand(scale * 0.90),
    maxDemand: roundDemand(scale * 1.10),
  };
}

/**
 * 结算当前营业日：计算每条商品线、追加不可变日记录并结转现金/库存。
 * 只在营业中且不存在未确认小票时可调用；不修改入参。
 */
export function settleDay(state: GameState): GameState {
  assertCanEdit(state, '营业结算');
  if (!Number.isInteger(state.day) || state.day < 1 || state.day > TOTAL_DAYS) {
    throw new Error(`营业日必须在 1–${TOTAL_DAYS} 之间。`);
  }

  const store = getStore(state.storeId);
  const event = getCurrentEvent(state);
  const eventMultiplier = event.impacts[state.storeId];
  const openingCash =
    state.records.length > 0
      ? (state.records[state.records.length - 1] as DayRecord).closingCash
      : INITIAL_CASH;

  const lines: DayProductLine[] = [];
  let purchaseSpend = 0;
  let totalRevenue = 0;
  let totalCogs = 0;

  for (const product of store.products) {
    const price = state.prices[product.id];
    const purchasedQty = state.purchasedToday[product.id];
    const currentInventory = state.inventory[product.id];
    const openingStock = currentInventory - purchasedQty;
    const stockBeforeSale = openingStock + purchasedQty;

    const priceFactor = computePriceFactor(product, price);
    const noisePercent = getNoisePercent(state.seed, state.day, product.id);
    const noiseFactor = noisePercent / 100;

    // 两者各自只做一次最终取整，再用于销量与记录。
    const noEventDemand = roundDemand(product.baseDemand * priceFactor * noiseFactor);
    const demand = roundDemand(
      product.baseDemand * priceFactor * eventMultiplier * noiseFactor,
    );
    const sold = Math.min(demand, stockBeforeSale);
    const revenue = sold * price;
    const cogs = sold * product.cost;
    const leftover = stockBeforeSale - sold;

    const line: DayProductLine = {
      productId: product.id,
      name: product.name,
      cost: product.cost,
      suggestedPrice: product.suggestedPrice,
      price,
      unitMargin: price - product.cost,
      openingStock,
      purchasedQty,
      stockBeforeSale,
      priceFactor,
      noisePercent,
      noEventDemand,
      demand,
      sold,
      leftover,
      revenue,
      cogs,
      grossProfit: revenue - cogs,
      stockout: demand > stockBeforeSale,
    };

    lines.push(line);
    purchaseSpend += purchasedQty * product.cost;
    totalRevenue += revenue;
    totalCogs += cogs;
  }

  const profit = totalRevenue - totalCogs;
  const closingCash = openingCash - purchaseSpend + totalRevenue;
  const inventoryValue = lines.reduce((sum, line) => sum + line.leftover * line.cost, 0);

  const record: DayRecord = {
    day: state.day,
    eventId: event.id,
    eventMultiplier,
    openingCash,
    purchaseSpend,
    totalRevenue,
    totalCogs,
    profit,
    closingCash,
    inventoryValue,
    totalAssets: closingCash + inventoryValue,
    lines,
  };
  const records = [...state.records, record];

  // 已售出库存不再属于店家；剩余部分（或空库存）进入下一日/期末。
  const nextInventory = { ...state.inventory };
  for (const line of lines) {
    nextInventory[line.productId] = line.leftover;
  }

  if (state.day === TOTAL_DAYS) {
    return {
      ...state,
      day: TOTAL_DAYS,
      cash: closingCash,
      inventory: nextInventory,
      purchasedToday: zeroProductNumbers(),
      status: 'finished',
      records,
      pendingReceipt: state.day,
    };
  }

  return {
    ...state,
    day: state.day + 1,
    cash: closingCash,
    inventory: nextInventory,
    purchasedToday: zeroProductNumbers(),
    status: 'playing',
    records,
    pendingReceipt: state.day,
  };
}

/** 玩家收下小票：只清除待确认标记，幂等且不改变其它任何字段。 */
export function acknowledgeReceipt(state: GameState): GameState {
  if (state.pendingReceipt === null) {
    return state;
  }
  return {
    ...state,
    pendingReceipt: null,
  };
}

/** 当前实物库存按进价计值。 */
export function getInventoryValue(state: GameState): number {
  const store = getStore(state.storeId);
  return store.products.reduce(
    (sum, product) => sum + state.inventory[product.id] * product.cost,
    0,
  );
}

/** 当前总资产 = 手头现金 + 库存进价估值。 */
export function getTotalAssets(state: GameState): number {
  return state.cash + getInventoryValue(state);
}

/** 累计已结算小票的收入、成本、利润，加上当前现金与库存的期末视图。 */
export function getSummary(state: GameState): GameSummary {
  let totalRevenue = 0;
  let totalCogs = 0;
  let totalProfit = 0;
  for (const record of state.records) {
    totalRevenue += record.totalRevenue;
    totalCogs += record.totalCogs;
    totalProfit += record.profit;
  }
  const endingInventoryValue = getInventoryValue(state);
  return {
    initialCash: INITIAL_CASH,
    totalRevenue,
    totalCogs,
    totalProfit,
    endingCash: state.cash,
    endingInventoryValue,
    endingAssets: state.cash + endingInventoryValue,
  };
}
