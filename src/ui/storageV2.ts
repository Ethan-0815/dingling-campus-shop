import {
  STORES,
  acknowledgeReceipt,
  buyStock,
  createGame,
  endGame,
  getStore,
  settleDay,
  toggleClearance,
  updatePrice,
} from '../game/v2';
import type { BuyFailureReason, DayRecord, GameState, ProductId, PurchaseEntry } from '../game/v2/contract';
import { isGameState, SAVE_KEY } from './storage';

const DATABASE = 'dingling-shop.save.v2';
const SCHEMA_VERSION = 1;
const CURRENT = 'current';
const DAILY = 'dayRecords';
const WEEKLY = 'weeklySnapshots';
const WEEK = 7;
const MAX_HISTORY_PAGE = 35;

export interface SaveIdentityV2 {
  runId: string;
  revision: number;
}

export interface SavedGameV2 extends SaveIdentityV2 {
  state: GameState;
}

export type SaveActionV2 =
  | { type: 'buy'; productId: ProductId; quantity: number; credit?: boolean }
  | { type: 'price'; productId: ProductId; price: number }
  | { type: 'clearance'; productId: ProductId }
  | { type: 'settle' }
  | { type: 'acknowledge'; day: number }
  | { type: 'end' };

export type SaveIssueV2 = 'unreadable' | 'invalid' | 'conflict' | 'failed';
type Failure = { ok: false; issue: SaveIssueV2; reason?: BuyFailureReason };
type SaveResult = { ok: true; saved: SavedGameV2 } | Failure;
type HistoryResult = { ok: true; records: DayRecord[]; nextBeforeDay: number | null } | Failure;
type LoadResult = {
  saved: SavedGameV2 | null;
  identity: SaveIdentityV2 | null;
  issue: 'invalid' | 'unreadable' | null;
  replacement: symbol | null;
};

class InvalidSave extends Error {}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function natural(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function positive(value: unknown): value is number {
  return natural(value) && value > 0;
}

function readIdentity(value: unknown): SaveIdentityV2 | null {
  if (!isObject(value) || typeof value.runId !== 'string' || !value.runId || !positive(value.revision)) return null;
  return { runId: value.runId, revision: value.revision };
}

function sameIdentity(left: SaveIdentityV2 | null, right: SaveIdentityV2 | null): boolean {
  return left?.runId === right?.runId && left?.revision === right?.revision;
}

function sameValue(expected: unknown, actual: unknown): boolean {
  if (Object.is(expected, actual)) return true;
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && expected.length === actual.length && sameEntries(expected, actual);
  }
  return isObject(expected) && isObject(actual) && sameEntries(expected, actual);
}

function sameEntries(expected: object, actual: object): boolean {
  const entries = Object.entries(expected);
  return entries.length === Object.keys(actual).length &&
    entries.every(([key, value]) => Object.hasOwn(actual, key) && sameValue(value, Reflect.get(actual, key)));
}

function initialState(value: unknown): GameState {
  if (!isObject(value) || value.version !== 2 || !natural(value.seed) || value.seed > 0xffffffff) throw new InvalidSave();
  const store = STORES.find(({ id }) => id === value.storeId);
  const { duration, difficulty } = value;
  if (!store || (duration !== null && duration !== 7 && duration !== 14 && duration !== 30) ||
      (difficulty !== 'easy' && difficulty !== 'standard' && difficulty !== 'hard')) throw new InvalidSave();
  return createGame(store.id, value.seed, duration, difficulty);
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, SCHEMA_VERSION);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error('IndexedDB upgrade blocked'));
    };
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(CURRENT);
      db.createObjectStore(DAILY, { keyPath: ['runId', 'day'] });
      db.createObjectStore(WEEKLY, { keyPath: ['runId', 'day'] });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (blocked) db.close();
      else resolve(db);
    };
  });
}

function resultOf(request: IDBRequest): Promise<unknown> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact<T>(mode: IDBTransactionMode, work: (transaction: IDBTransaction) => Promise<T>): Promise<T> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction([CURRENT, DAILY, WEEKLY], mode);
    const completion = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
    });
    const operation = work(transaction).catch((error: unknown) => {
      try { transaction.abort(); } catch { /* 事务已结束。 */ }
      throw error;
    });
    const [result, settled] = await Promise.allSettled([operation, completion]);
    if (result.status === 'rejected') throw result.reason;
    if (settled.status === 'rejected') throw settled.reason;
    return result.value;
  } finally {
    db.close();
  }
}

function get(transaction: IDBTransaction, store: string, key: IDBValidKey): Promise<unknown> {
  return resultOf(transaction.objectStore(store).get(key));
}

async function hasCurrent(transaction: IDBTransaction, raw: unknown): Promise<boolean> {
  return raw !== undefined || await resultOf(transaction.objectStore(CURRENT).getKey(CURRENT)) === CURRENT;
}

function matchesRun(state: Record<string, unknown>, start: GameState): boolean {
  return state.version === 2 && state.storeId === start.storeId && state.seed === start.seed &&
    state.duration === start.duration && state.difficulty === start.difficulty && state.initialCash === start.initialCash;
}

function completedDays(state: Record<string, unknown>): number {
  if (!isObject(state.totals) || !natural(state.totals.daysOperated)) throw new InvalidSave();
  return state.totals.daysOperated;
}

function checkedInventory(state: GameState, initial: GameState): number {
  if (!isObject(state.inventory) || !Array.isArray(state.batches)) throw new InvalidSave();
  const store = getStore(state.storeId);
  const products = new Map(store.products.map(product => [product.id, product]));
  const inventory = { ...initial.inventory };
  const ids = new Set<string>();
  const lastArrival = state.pendingReceipt === null ? state.day : state.totals.daysOperated;
  let usedSpace = 0;
  let value = 0;
  for (const batch of state.batches) {
    if (!isObject(batch) || !positive(batch.quantity) || !positive(batch.arrivedDay) ||
        batch.arrivedDay > lastArrival || typeof batch.id !== 'string' || ids.has(batch.id)) throw new InvalidSave();
    const product = products.get(batch.productId);
    if (!product) throw new InvalidSave();
    const expiresDay = product.shelfLife === null ? null : batch.arrivedDay + product.shelfLife - 1;
    if (batch.expiresDay !== expiresDay || (expiresDay !== null && expiresDay <= state.totals.daysOperated)) throw new InvalidSave();
    ids.add(batch.id);
    inventory[product.id] += batch.quantity;
    usedSpace += product.space * batch.quantity;
    value += product.cost * 10 * batch.quantity;
  }
  if (usedSpace > store.capacity || !sameValue(inventory, state.inventory)) throw new InvalidSave();
  return value;
}

function checkReceiptBalances(state: GameState, receipt: DayRecord, inventoryValue: number, debt: number): void {
  if (!isObject(receipt) || !Array.isArray(receipt.lines) || ![
    receipt.openingCash, receipt.purchaseSpend, receipt.totalRevenue, receipt.rentPaid, receipt.rentDue,
    receipt.debtPayment, receipt.openingDebt, receipt.creditSpend, receipt.newRentDebt, receipt.rentRepaid,
    receipt.creditRepaid,
  ].every(natural)) throw new InvalidSave();
  const assetValue = state.cash + inventoryValue;
  if (receipt.day !== state.totals.daysOperated || receipt.inventoryValue !== inventoryValue ||
      receipt.closingCash !== state.cash || receipt.totalAssets !== assetValue || receipt.debt !== debt ||
      receipt.netAssets !== assetValue - debt || receipt.newRentDebt !== receipt.rentDue - receipt.rentPaid ||
      receipt.debtPayment !== receipt.rentRepaid + receipt.creditRepaid ||
      receipt.closingCash !== receipt.openingCash - receipt.purchaseSpend + receipt.totalRevenue - receipt.rentPaid - receipt.debtPayment ||
      receipt.debt !== receipt.openingDebt + receipt.creditSpend + receipt.newRentDebt - receipt.debtPayment) throw new InvalidSave();
  for (const { id } of getStore(state.storeId).products) {
    const line = receipt.lines.find(row => isObject(row) && row.productId === id);
    if (line?.leftover !== state.inventory[id]) throw new InvalidSave();
  }
}

/** 周快照充当后续重放的起点，先核对从本地账目独立算出的金额。 */
function checkBalances(state: GameState, initial: GameState): void {
  const { cash, debtRent, debtCredit, creditUsed, creditLimit, creditRemaining, pendingReceipt, totals } = state;
  if (!isObject(totals) || ![cash, debtRent, debtCredit, creditRemaining, totals.totalRevenue, totals.totalCogs,
    totals.totalSpoilage, totals.totalRent, totals.totalDebtRepaid].every(natural) || !Number.isSafeInteger(totals.totalProfit) ||
    creditLimit !== initial.creditLimit || creditRemaining > creditLimit || debtCredit > creditLimit ||
    debtRent > totals.totalRent || typeof creditUsed !== 'boolean' || (debtCredit > 0 && !creditUsed)) throw new InvalidSave();

  const inventoryValue = checkedInventory(state, initial);
  const debt = debtRent + debtCredit;
  if (totals.totalProfit !== totals.totalRevenue - totals.totalCogs - totals.totalSpoilage - totals.totalRent ||
      totals.totalProfit !== cash + inventoryValue - debt - initial.initialCash) throw new InvalidSave();
  if (pendingReceipt !== null) checkReceiptBalances(state, pendingReceipt, inventoryValue, debt);
}

function replayPurchase(state: GameState, value: unknown): GameState {
  if (!isObject(value) || typeof value.credit !== 'boolean' || !positive(value.quantity) ||
      !getStore(state.storeId).products.some(({ id }) => id === value.productId)) throw new InvalidSave();
  const purchase = value as unknown as PurchaseEntry;
  const result = buyStock(state, purchase.productId, purchase.quantity, purchase.credit);
  if (!result.ok) throw new InvalidSave();
  return result.state;
}

function replayEdits(state: GameState, prices: unknown, purchases: unknown, clearanceIds: unknown): GameState {
  if (!isObject(prices) || !Array.isArray(purchases) || !Array.isArray(clearanceIds) ||
      new Set(clearanceIds).size !== clearanceIds.length) throw new InvalidSave();
  let replay = state;
  for (const { id } of getStore(state.storeId).products) {
    const price = prices[id];
    if (!positive(price)) throw new InvalidSave();
    replay = updatePrice(replay, id, price);
    if (replay.prices[id] !== price) throw new InvalidSave();
  }
  for (const purchase of purchases) replay = replayPurchase(replay, purchase);
  for (const value of clearanceIds) {
    const product = getStore(state.storeId).products.find(({ id }) => id === value);
    if (!product) throw new InvalidSave();
    replay = toggleClearance(replay, product.id);
    if (!replay.clearance[product.id]) throw new InvalidSave();
  }
  return replay;
}

function rulesCheck<T>(apply: () => T): T {
  try {
    return apply();
  } catch (error) {
    if (error instanceof InvalidSave) throw error;
    throw new InvalidSave('经营规则校验失败', { cause: error });
  }
}

function replayDay(state: GameState, value: unknown, day: number): GameState {
  return rulesCheck(() => {
    const open = acknowledgeReceipt(state);
    if (open.status !== 'playing' || open.day !== day || !isObject(value) || !Array.isArray(value.lines)) throw new InvalidSave();
    const prices: Record<string, unknown> = Object.create(null);
    for (const row of value.lines) {
      if (!isObject(row) || typeof row.productId !== 'string') throw new InvalidSave();
      prices[row.productId] = row.price;
    }
    const settled = settleDay(replayEdits(open, { ...prices }, value.purchases, value.clearanceProductIds));
    if (!settled.pendingReceipt || !sameValue(settled.pendingReceipt, value)) throw new InvalidSave();
    return settled;
  });
}

async function readRecord(transaction: IDBTransaction, runId: string, day: number): Promise<unknown> {
  const entry = await get(transaction, DAILY, [runId, day]);
  if (!isObject(entry) || entry.runId !== runId || entry.day !== day) throw new InvalidSave();
  return entry.record;
}

async function readCheckpoint(transaction: IDBTransaction, runId: string, day: number, start: GameState): Promise<GameState> {
  if (day === 0) return start;
  const entry = await get(transaction, WEEKLY, [runId, day]);
  if (!isObject(entry) || entry.runId !== runId || entry.day !== day || !isObject(entry.state) ||
      !matchesRun(entry.state, start) || completedDays(entry.state) !== day || !entry.state.pendingReceipt) throw new InvalidSave();
  if (!sameValue(entry.state.pendingReceipt, await readRecord(transaction, runId, day))) throw new InvalidSave();
  const state = entry.state as unknown as GameState;
  checkBalances(state, start);
  return state;
}

function checkpointBefore(day: number): number {
  return Math.max(0, Math.floor((day - 1) / WEEK) * WEEK);
}

async function replayDays(
  transaction: IDBTransaction, runId: string, start: GameState, first: number, last: number,
): Promise<{ state: GameState; records: DayRecord[] }> {
  const base = checkpointBefore(first);
  let state = await readCheckpoint(transaction, runId, base, start);
  const records: DayRecord[] = [];
  for (let day = base + 1; day <= last; day++) {
    state = replayDay(state, await readRecord(transaction, runId, day), day);
    if (day >= first && state.pendingReceipt) records.push(state.pendingReceipt);
    if (day % WEEK === 0 && !sameValue(state, await readCheckpoint(transaction, runId, day, start))) throw new InvalidSave();
  }
  return { state, records };
}

async function restoreState(transaction: IDBTransaction, runId: string, rawState: unknown): Promise<GameState> {
  if (!isObject(rawState)) throw new InvalidSave();
  const first = initialState(rawState);
  const completed = completedDays(rawState);
  let { state } = await replayDays(transaction, runId, first, completed, completed);
  return rulesCheck(() => {
    if (rawState.pendingReceipt === null) {
      state = acknowledgeReceipt(state);
      if (state.status === 'playing') {
        const { clearance } = rawState;
        if (!isObject(clearance)) throw new InvalidSave();
        const clearanceIds = Object.keys(clearance).filter((key) => clearance[key] === true);
        state = replayEdits(state, rawState.prices, rawState.purchases, clearanceIds);
      }
      if (rawState.endReason === 'voluntary') state = endGame(state);
    }
    if (!sameValue(state, rawState)) throw new InvalidSave();
    checkBalances(state, first);
    return state;
  });
}

function clearPreviousRun(transaction: IDBTransaction, runId: string): void {
  const days = IDBKeyRange.bound([runId, 1], [runId, Number.MAX_SAFE_INTEGER]);
  transaction.objectStore(DAILY).delete(days);
  transaction.objectStore(WEEKLY).delete(days);
}

function duplicateAcknowledgement(state: GameState, action: SaveActionV2): boolean {
  return action.type === 'acknowledge' && positive(action.day) && !state.pendingReceipt && action.day === state.totals.daysOperated;
}

function applyAction(state: GameState, action: SaveActionV2): GameState | Failure {
  switch (action.type) {
    case 'buy': {
      if (action.credit !== undefined && typeof action.credit !== 'boolean') break;
      const result = buyStock(state, action.productId, action.quantity, action.credit);
      return result.ok ? result.state : { ok: false, issue: 'invalid', reason: result.reason };
    }
    case 'price': {
      const next = updatePrice(state, action.productId, action.price);
      if (next.prices[action.productId] === action.price && positive(action.price)) return next;
      break;
    }
    case 'clearance': {
      const next = toggleClearance(state, action.productId);
      if (next.clearance[action.productId] !== state.clearance[action.productId]) return next;
      break;
    }
    case 'settle': {
      const next = settleDay(state);
      if (state.pendingReceipt === null && next.pendingReceipt !== null) return next;
      break;
    }
    case 'acknowledge':
      if (state.pendingReceipt?.day === action.day) return acknowledgeReceipt(state);
      if (duplicateAcknowledgement(state, action)) return state;
      break;
    case 'end': {
      const next = endGame(state);
      if (next.endReason === 'voluntary') return next;
      break;
    }
  }
  return { ok: false, issue: 'invalid' };
}

function failure(error: unknown, fallback: SaveIssueV2): Failure {
  return { ok: false, issue: error instanceof InvalidSave ? 'invalid' : fallback };
}

/** 仅通过 v1 的读校验入口读取原键，独立于新版数据库。 */
export function readLegacySave(storage?: Pick<Storage, 'getItem'>) {
  let raw: string | null;
  try {
    raw = (storage ?? localStorage).getItem(SAVE_KEY);
  } catch {
    return { saved: null, issue: 'unreadable' as const };
  }
  if (raw !== null) {
    try {
      const state: unknown = JSON.parse(raw);
      if (isGameState(state)) return { saved: state, issue: null };
    } catch { /* 无法解析的旧档沿用 v1 的无档处理。 */ }
  }
  return { saved: null, issue: null };
}

/** 保存修订与日账、周快照共享一个事务。调用方在提交成功后更新界面。 */
export async function openSaveSlotV2() {
  let loaded: LoadResult;
  let damagedRaw: unknown;
  try {
    loaded = await transact('readonly', async (transaction): Promise<LoadResult> => {
      const raw = await get(transaction, CURRENT, CURRENT);
      if (!await hasCurrent(transaction, raw)) return { saved: null, identity: null, issue: null, replacement: null };
      const identity = readIdentity(raw);
      if (!identity || !isObject(raw)) {
        damagedRaw = raw;
        return { saved: null, identity: null, issue: 'invalid', replacement: Symbol() };
      }
      try {
        const state = await restoreState(transaction, identity.runId, raw.state);
        return { saved: { ...identity, state }, identity, issue: null, replacement: null };
      } catch (error) {
        return { saved: null, identity, issue: error instanceof InvalidSave ? 'invalid' : 'unreadable', replacement: null };
      }
    });
  } catch {
    loaded = { saved: null, identity: null, issue: 'unreadable', replacement: null };
  }

  async function start(expected: SaveIdentityV2 | null, state: GameState, replacement?: symbol | null): Promise<SaveResult> {
    try {
      const initial = initialState(state);
      if (!sameValue(initial, state)) return { ok: false, issue: 'invalid' };
      return await transact('readwrite', async (transaction): Promise<SaveResult> => {
        const raw = await get(transaction, CURRENT, CURRENT);
        const actual = readIdentity(raw);
        const replacingDamage = expected === null && loaded.replacement !== null && replacement === loaded.replacement;
        if (replacingDamage) {
          if (actual || !await hasCurrent(transaction, raw) || !sameValue(damagedRaw, raw)) return { ok: false, issue: 'conflict' };
        } else {
          if (!actual && await hasCurrent(transaction, raw)) return { ok: false, issue: 'invalid' };
          if (!sameIdentity(actual, expected)) return { ok: false, issue: 'conflict' };
        }
        const runId = crypto.getRandomValues(new Uint32Array(4)).join('-');
        const saved = { runId, revision: 1, state: initial };
        transaction.objectStore(CURRENT).put(saved, CURRENT);
        if (actual) clearPreviousRun(transaction, actual.runId);
        if (replacingDamage) {
          transaction.objectStore(DAILY).clear();
          transaction.objectStore(WEEKLY).clear();
        }
        return { ok: true, saved };
      });
    } catch (error) {
      return failure(error, 'failed');
    }
  }

  async function commit(expected: SaveIdentityV2, action: SaveActionV2): Promise<SaveResult> {
    try {
      return await transact('readwrite', async (transaction): Promise<SaveResult> => {
        const raw = await get(transaction, CURRENT, CURRENT);
        const identity = readIdentity(raw);
        if (!identity || !isObject(raw) || identity.runId !== expected.runId) return { ok: false, issue: 'conflict' };
        const matchesRevision = identity.revision === expected.revision;
        if (!matchesRevision && !(action.type === 'acknowledge' && identity.revision === expected.revision + 1)) {
          return { ok: false, issue: 'conflict' };
        }
        const state = await restoreState(transaction, identity.runId, raw.state);
        if (!matchesRevision) {
          return duplicateAcknowledgement(state, action) ? { ok: true, saved: { ...identity, state } } : { ok: false, issue: 'conflict' };
        }
        const next = rulesCheck(() => applyAction(state, action));
        if ('ok' in next) return next;
        if (sameValue(state, next)) return { ok: true, saved: { ...identity, state } };
        if (!positive(identity.revision + 1)) return { ok: false, issue: 'invalid' };
        const saved = { runId: identity.runId, revision: identity.revision + 1, state: next };
        transaction.objectStore(CURRENT).put(saved, CURRENT);
        if (action.type === 'settle' && next.pendingReceipt) {
          const { day } = next.pendingReceipt;
          const { runId } = identity;
          transaction.objectStore(DAILY).add({ runId, day, record: next.pendingReceipt });
          if (day % WEEK === 0) transaction.objectStore(WEEKLY).add({ runId, day, state: next });
        }
        return { ok: true, saved };
      });
    } catch (error) {
      return failure(error, 'failed');
    }
  }

  async function readHistory(runId: string, beforeDay?: number, limit = WEEK): Promise<HistoryResult> {
    if (!positive(limit) || (beforeDay !== undefined && !positive(beforeDay))) return { ok: false, issue: 'invalid' };
    try {
      return await transact('readonly', async (transaction): Promise<HistoryResult> => {
        const raw = await get(transaction, CURRENT, CURRENT);
        if (readIdentity(raw)?.runId !== runId || !isObject(raw)) return { ok: false, issue: 'conflict' };
        if (!isObject(raw.state)) return { ok: false, issue: 'invalid' };
        const completed = completedDays(raw.state);
        const last = beforeDay === undefined ? completed : Math.min(completed, beforeDay - 1);
        if (last === 0) return { ok: true, records: [], nextBeforeDay: null };
        const first = Math.max(1, last - Math.min(limit, MAX_HISTORY_PAGE) + 1);
        const { records } = await replayDays(transaction, runId, initialState(raw.state), first, last);
        return { ok: true, records, nextBeforeDay: first > 1 ? first : null };
      });
    } catch (error) {
      return failure(error, 'unreadable');
    }
  }

  return { ...loaded, start, commit, readHistory };
}
