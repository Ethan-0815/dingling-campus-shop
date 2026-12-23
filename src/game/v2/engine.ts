import { getRules, getStore, STORES } from './catalog';
import { EVENTS } from './events';
import { normalizeSeed, shuffleWithSeed } from '../rng';
import type { Difficulty, Duration, GameState, ProductId, StoreId, EventId } from './contract';

import type { DayProductLine, DayRecord, AchievementId } from './contract';
import { getCurrentEvent, resolveDemand } from './market';
import {
  assertEditable,
  getDebt,
  getClearanceQuantity,
  getClearancePrice,
  consumeBatches,
} from './inventory';
export {
  getCurrentEvent,
  getDemandForecast,
  getEventMultiplier,
  MIN_PRICE,
  MAX_PRICE,
  computePriceFactor,
} from './market';
export {
  getClearancePrice,
  getClearanceQuantity,
  getMaxPurchase,
  getDebt,
  getTotalAssets,
  getInventoryValue,
  getSummary,
  getUsedCapacity,
  updatePrice,
  buyStock,
  toggleClearance,
} from './inventory';
const products = STORES.flatMap((s) => s.products);
const emptyInventory = Object.fromEntries(products.map((p) => [p.id, 0])) as Record<
  ProductId,
  number
>;
const noClearance = Object.fromEntries(products.map((p) => [p.id, false])) as Record<
  ProductId,
  boolean
>;

function drawWeek(seed: number, day: number, duration: Duration, last?: EventId) {
  const ids = shuffleWithSeed(
    EVENTS.map((e) => e.id),
    seed + Math.imul(day - 1, 0x85ebca6b),
  );
  if (ids[0] === last) [ids[0], ids[1]] = [ids[1], ids[0]];
  return ids.slice(0, duration === null ? 7 : Math.min(7, duration - day + 1));
}

export function createGame(
  storeId: StoreId,
  seed: number,
  duration: Duration = 7,
  difficulty: Difficulty = 'standard',
): GameState {
  if (![null, 7, 14, 30].includes(duration)) throw new RangeError('未知经营时长。');
  const { initialCash } = getRules(storeId, difficulty);
  const prices = { ...emptyInventory };
  for (const p of getStore(storeId).products) prices[p.id] = p.suggestedPrice;
  seed = normalizeSeed(seed);
  return {
    version: 2,
    storeId,
    seed,
    duration,
    difficulty,
    day: 1,
    initialCash,
    cash: initialCash,
    prices,
    inventory: { ...emptyInventory },
    purchasedToday: { ...emptyInventory },
    batches: [],
    clearance: { ...noClearance },
    eventOrder: drawWeek(seed, 1, duration),
    status: 'playing',
    endReason: null,
    purchases: [],
    pendingReceipt: null,
    totals: {
      totalRevenue: 0,
      totalCogs: 0,
      totalProfit: 0,
      totalRent: 0,
      totalSpoilage: 0,
      totalDebtRepaid: 0,
      daysOperated: 0,
    },
    debtRent: 0,
    debtCredit: 0,
    rescueDay: null,
    rescueDaysRemaining: 0,
    creditUsed: false,
    creditLimit: initialCash / 2,
    creditRemaining: 0,
    achievements: [],
    bestProfit: null,
    noSpoilageDays: 0,
  };
}
function sales(s: GameState) {
  const event = getCurrentEvent(s);
  const soldPerProduct = { ...emptyInventory };
  const creditQty = { ...emptyInventory };
  let purchaseSpend = 0,
    creditSpend = 0;
  for (const p of s.purchases) {
    if (p.credit) {
      creditQty[p.productId] += p.quantity;
      creditSpend += p.cost;
    } else purchaseSpend += p.cost;
  }
  const lines: DayProductLine[] = [];
  const clearanceProductIds: ProductId[] = [];
  let totalRevenue = 0,
    totalCogs = 0,
    inventoryValue = 0,
    spoilageCost = 0,
    perishable = false;
  for (const product of getStore(s.storeId).products) {
    const { id, name, cost, suggestedPrice } = product;
    const stockBeforeSale = s.inventory[id];
    const price = s.prices[id];
    const purchasedQty = s.purchasedToday[id];
    if (stockBeforeSale > 0 && product.shelfLife !== null) perishable = true;
    const clearancePrice = s.clearance[id] ? getClearancePrice(s, id) : null;
    if (clearancePrice !== null) clearanceProductIds.push(id);
    const demand = resolveDemand(s, product, event, clearancePrice);
    const eligible = clearancePrice === null ? 0 : getClearanceQuantity(s, id);
    const clearanceSold = Math.min(eligible, demand.clearanceDemand);
    // 当天只有一组顾客。折扣成交先占用愿意支付正价的客流。
    const regularSold = Math.min(
      stockBeforeSale - eligible,
      Math.max(0, demand.demand - clearanceSold),
    );
    const sold = regularSold + clearanceSold;
    soldPerProduct[id] = sold;
    const revenue = price * (7 * clearanceSold + 10 * regularSold);
    const cogs = cost * 10 * sold;
    totalRevenue += revenue;
    totalCogs += cogs;
    lines.push({
      productId: id,
      name,
      cost,
      suggestedPrice,
      price,
      clearancePrice,
      unitMargin: price - cost,
      openingStock: stockBeforeSale - purchasedQty,
      purchasedQty,
      creditPurchasedQty: creditQty[id],
      stockBeforeSale,
      ...demand,
      sold,
      clearanceSold,
      leftover: stockBeforeSale - sold,
      spoiled: 0,
      revenue,
      cogs,
      grossProfit: revenue - cogs,
      stockout: demand.demand > sold,
    });
  }
  const { batches, spoiled } = consumeBatches(s, soldPerProduct);
  const inventory = { ...emptyInventory };
  for (const line of lines) {
    line.spoiled = spoiled[line.productId];
    line.leftover -= line.spoiled;
    inventory[line.productId] = line.leftover;
    spoilageCost += line.spoiled * line.cost * 10;
    inventoryValue += line.leftover * line.cost * 10;
  }
  return {
    batches,
    inventory,
    perishable,
    record: {
      eventId: event.id,
      eventMultiplier: event.impacts[s.storeId],
      openingCash: s.cash + purchaseSpend,
      purchaseSpend,
      creditSpend,
      totalRevenue,
      totalCogs,
      spoilageCost,
      inventoryValue,
      lines,
      clearanceProductIds,
      purchases: s.purchases,
    },
  };
}

function payRentAndDebts(s: GameState, totalRevenue: number) {
  const available = s.cash + totalRevenue;
  const rentDue = s.rescueDay === null ? getRules(s.storeId, s.difficulty).rent : 0;
  const rentPaid = Math.min(available, rentDue);
  const newRentDebt = rentDue - rentPaid;
  const rentRepaid = Math.min(available - rentPaid, s.debtRent);
  const creditRepaid = Math.min(available - rentPaid - rentRepaid, s.debtCredit);
  const debtPayment = rentRepaid + creditRepaid;
  const debtRent = s.debtRent + newRentDebt - rentRepaid;
  const debtCredit = s.debtCredit - creditRepaid;
  const debt = debtRent + debtCredit;
  const closingCash = available - rentPaid - debtPayment;
  return {
    debtRent,
    debtCredit,
    record: {
      rentDue,
      rentPaid,
      newRentDebt,
      rentRepaid,
      creditRepaid,
      debtPayment,
      debt,
      closingCash,
    },
  };
}

export function settleDay(s: GameState): GameState {
  assertEditable(s);
  if (!Number.isSafeInteger(s.day) || s.day < 1 || (s.duration !== null && s.day > s.duration))
    throw new Error('营业日超出范围。');
  const sale = sales(s);
  const { totalRevenue, totalCogs, spoilageCost, inventoryValue, lines, creditSpend } = sale.record;
  const payment = payRentAndDebts(s, totalRevenue);
  const { debt, rentDue, closingCash, debtPayment } = payment.record;
  const totalAssets = closingCash + inventoryValue;
  const profit = totalRevenue - totalCogs - spoilageCost - rentDue;
  const reason =
    debt > 0 && s.rescueDay === 3 ? 'bankruptcy' : s.day === s.duration ? 'duration' : null;
  const day = reason ? s.day : s.day + 1;
  const rescueDay = debt === 0 || reason ? null : (s.rescueDay ?? 0) + 1;
  const noSpoilageDays = sale.perishable && spoilageCost === 0 ? s.noSpoilageDays + 1 : 0;
  const achievements: AchievementId[] = [];
  if (s.rescueDay !== null && debt === 0) achievements.push('comeback');
  if (noSpoilageDays === 7 && !s.achievements.includes('no-spoilage'))
    achievements.push('no-spoilage');
  if (totalRevenue > 0 && lines.every((l) => !l.stockout && !l.leftover && !l.spoiled))
    achievements.push('precise-order');
  if (profit > 0 && s.day === 1) achievements.push('opening-day');
  if (profit > 0 && s.bestProfit !== null && profit > s.bestProfit)
    achievements.push('record-profit');
  const pendingReceipt: DayRecord = {
    day: s.day,
    ...sale.record,
    ...payment.record,
    profit,
    totalAssets,
    openingDebt: getDebt(s) - creditSpend,
    netAssets: totalAssets - debt,
    rescueDay: s.rescueDay,
    achievements,
  };
  const t = s.totals;
  const totals = {
    totalRevenue: t.totalRevenue + totalRevenue,
    totalCogs: t.totalCogs + totalCogs,
    totalProfit: t.totalProfit + profit,
    totalRent: t.totalRent + rentDue,
    totalSpoilage: t.totalSpoilage + spoilageCost,
    totalDebtRepaid: t.totalDebtRepaid + debtPayment,
    daysOperated: t.daysOperated + 1,
  };
  return {
    ...s,
    day,
    cash: closingCash,
    batches: sale.batches,
    inventory: sale.inventory,
    purchasedToday: { ...emptyInventory },
    purchases: [],
    clearance: { ...noClearance },
    eventOrder:
      !reason && s.day % 7 === 0
        ? drawWeek(s.seed, day, s.duration, sale.record.eventId)
        : s.eventOrder,
    status: reason === 'bankruptcy' ? 'bankrupt' : reason ? 'finished' : 'playing',
    endReason: reason,
    pendingReceipt,
    totals,
    debtRent: payment.debtRent,
    debtCredit: payment.debtCredit,
    rescueDay,
    rescueDaysRemaining: rescueDay === null ? 0 : 4 - rescueDay,
    creditRemaining: rescueDay !== null && !s.creditUsed ? s.creditLimit : 0,
    achievements: [...new Set([...s.achievements, ...achievements])],
    bestProfit: s.bestProfit === null ? profit : Math.max(s.bestProfit, profit),
    noSpoilageDays,
  };
}

export function acknowledgeReceipt(s: GameState): GameState {
  return s.pendingReceipt ? { ...s, pendingReceipt: null } : s;
}
export function endGame(s: GameState): GameState {
  assertEditable(s);
  if (s.duration !== null) throw new Error('仅无限模式可以提前结算。');
  return { ...s, status: 'finished', endReason: 'voluntary' };
}
