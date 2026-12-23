import { getProduct, getStore } from './catalog';
import { assertPrice, ownedProduct } from './market';
import type {
  BuyResult,
  BuyFailureReason,
  GameState,
  GameSummary,
  ProductId,
  StockBatch,
} from './contract';

function locked(s: GameState) {
  return s.status !== 'playing' || s.pendingReceipt !== null;
}
export function assertEditable(s: GameState) {
  if (locked(s)) throw new Error('请先收下小票，终局后无法继续操作。');
}

export function updatePrice(s: GameState, id: ProductId, price: number): GameState {
  assertEditable(s);
  ownedProduct(s, id);
  assertPrice(price);
  return { ...s, prices: { ...s.prices, [id]: price } };
}

export function getUsedCapacity(s: GameState) {
  return getStore(s.storeId).products.reduce((n, p) => n + p.space * s.inventory[p.id], 0);
}
export function getInventoryValue(s: GameState) {
  return getStore(s.storeId).products.reduce((n, p) => n + p.cost * 10 * s.inventory[p.id], 0);
}
export function getTotalAssets(s: GameState) {
  return s.cash + getInventoryValue(s);
}
export function getDebt(s: GameState) {
  return s.debtRent + s.debtCredit;
}
export function getSummary(s: GameState): GameSummary {
  const endingInventoryValue = getInventoryValue(s);
  const endingAssets = s.cash + endingInventoryValue;
  const debt = getDebt(s);
  return {
    ...s.totals,
    initialCash: s.initialCash,
    endingCash: s.cash,
    endingAssets,
    endingInventoryValue,
    debt,
    netAssets: endingAssets - debt,
    endReason: s.endReason,
  };
}

function limits(s: GameState, id: ProductId, credit: boolean) {
  const p = ownedProduct(s, id);
  const space = Math.floor((getStore(s.storeId).capacity - getUsedCapacity(s)) / p.space);
  const funds = Math.floor((credit ? s.creditRemaining : s.cash) / (10 * p.cost));
  return { space, funds, maxQuantity: Math.min(space, funds) };
}
export function getMaxPurchase(s: GameState, id: ProductId, credit = false) {
  return locked(s) ? 0 : limits(s, id, credit).maxQuantity;
}

export function buyStock(s: GameState, id: ProductId, quantity: number, credit = false): BuyResult {
  if (locked(s)) return { ok: false, reason: 'locked', state: s, maxQuantity: 0 };
  const { space, funds, maxQuantity } = limits(s, id, credit);
  const fail = (reason: BuyFailureReason): BuyResult => ({
    ok: false,
    reason,
    state: s,
    maxQuantity,
  });
  if (!Number.isSafeInteger(quantity) || quantity < 1) return fail('invalid-quantity');
  if (credit && (s.rescueDay === null || s.creditRemaining === 0))
    return fail('credit-unavailable');
  if (quantity > funds) return fail(credit ? 'credit-limit' : 'insufficient-cash');
  if (quantity > space) return fail('insufficient-capacity');
  const p = getProduct(id);
  const cost = p.cost * 10 * quantity;
  const batch: StockBatch = {
    id: s.day + '-' + (s.purchases.length + 1),
    productId: id,
    quantity,
    arrivedDay: s.day,
    expiresDay: p.shelfLife === null ? null : s.day + p.shelfLife - 1,
  };
  return {
    ok: true,
    state: {
      ...s,
      cash: s.cash - (credit ? 0 : cost),
      debtCredit: s.debtCredit + (credit ? cost : 0),
      creditUsed: s.creditUsed || credit,
      creditRemaining: s.creditRemaining - (credit ? cost : 0),
      purchases: [...s.purchases, { productId: id, quantity, credit, cost }],
      inventory: { ...s.inventory, [id]: s.inventory[id] + quantity },
      purchasedToday: { ...s.purchasedToday, [id]: s.purchasedToday[id] + quantity },
      batches: [...s.batches, batch],
    },
  };
}

export function getClearanceQuantity(s: GameState, id: ProductId) {
  ownedProduct(s, id);
  if (s.rescueDay !== null) return s.inventory[id];
  return s.batches.reduce(
    (total, b) =>
      total +
      (b.productId === id && b.expiresDay !== null && b.expiresDay <= s.day + 1 ? b.quantity : 0),
    0,
  );
}
export function getClearancePrice(s: GameState, id: ProductId) {
  ownedProduct(s, id);
  return (s.prices[id] * 7) / 10;
}
export function toggleClearance(s: GameState, id: ProductId): GameState {
  assertEditable(s);
  if (getClearanceQuantity(s, id) <= 0) throw new Error('暂无可清仓商品。');
  return { ...s, clearance: { ...s.clearance, [id]: !s.clearance[id] } };
}

// 保质期由商品决定，同品按到货顺序排列，临期批次必然是队首。
export function consumeBatches(s: GameState, sold: Record<ProductId, number>) {
  const remaining = { ...sold };
  const spoiled = { ...sold };
  for (const p of getStore(s.storeId).products) spoiled[p.id] = 0;
  const batches: StockBatch[] = [];
  for (const b of s.batches) {
    const id = b.productId;
    const taken = Math.min(remaining[id], b.quantity);
    const quantity = b.quantity - taken;
    remaining[id] -= taken;
    if (quantity === 0) continue;
    if (b.expiresDay !== null && b.expiresDay <= s.day) spoiled[id] += quantity;
    else batches.push({ ...b, quantity });
  }
  return { batches, spoiled };
}
