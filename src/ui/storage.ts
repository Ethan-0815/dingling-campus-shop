import {
  EVENTS,
  MAX_PRICE,
  MIN_PRICE,
  STORES,
  TOTAL_DAYS,
  acknowledgeReceipt,
  buyStock,
  createGame,
  getStore,
  settleDay,
  updatePrice,
} from '../game';
import type { GameState, ProductId, StoreId } from '../game';

/** 单槽存档。版本写在键名与 state.version 里，读到未知版本时按无档处理。 */
export const SAVE_KEY = 'dingling-shop.save.v1';

const STORE_IDS = new Set<string>(STORES.map((store) => store.id));
const EVENT_IDS = new Set<string>(EVENTS.map((event) => event.id));
const ALL_PRODUCT_IDS = STORES.flatMap((store) => store.products.map((product) => product.id));
const PRODUCT_ID_SET = new Set<string>(ALL_PRODUCT_IDS);

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isPriceRecord(value: unknown, activeProductIds: Set<string>): value is Record<ProductId, number> {
  if (!isRecord(value)) return false;
  return ALL_PRODUCT_IDS.every((id) => {
    const price = value[id];
    if (typeof price !== 'number' || !Number.isInteger(price)) return false;
    // 契约：只有当前店铺的三件商品有真实售价，其余六件始终由引擎写成 0。
    if (activeProductIds.has(id)) return price >= MIN_PRICE && price <= MAX_PRICE;
    return price === 0;
  });
}

function isCountRecord(value: unknown): value is Record<ProductId, number> {
  if (!isRecord(value)) return false;
  return ALL_PRODUCT_IDS.every((id) => isNonNegativeInt(value[id]));
}

function isProductLine(value: unknown, allowedProducts: Set<string>): boolean {
  if (!isRecord(value)) return false;
  if (typeof value.productId !== 'string' || !allowedProducts.has(value.productId)) return false;
  if (typeof value.name !== 'string' || typeof value.stockout !== 'boolean') return false;
  const numericFields = [
    'cost',
    'suggestedPrice',
    'price',
    'unitMargin',
    'openingStock',
    'purchasedQty',
    'stockBeforeSale',
    'priceFactor',
    'noisePercent',
    'noEventDemand',
    'demand',
    'sold',
    'leftover',
    'revenue',
    'cogs',
    'grossProfit',
  ];
  return numericFields.every((field) => isFiniteNumber(value[field]));
}

function isDayRecord(value: unknown, expectedDay: number, allowedProducts: Set<string>, expectedLines: number): boolean {
  if (!isRecord(value)) return false;
  if (value.day !== expectedDay) return false;
  if (typeof value.eventId !== 'string' || !EVENT_IDS.has(value.eventId)) return false;
  const numericFields = [
    'eventMultiplier',
    'openingCash',
    'purchaseSpend',
    'totalRevenue',
    'totalCogs',
    'profit',
    'closingCash',
    'inventoryValue',
    'totalAssets',
  ];
  if (!numericFields.every((field) => isFiniteNumber(value[field]))) return false;
  if (!Array.isArray(value.lines) || value.lines.length !== expectedLines) return false;
  const seen = new Set<string>();
  for (const line of value.lines) {
    if (!isProductLine(line, allowedProducts) || typeof line.productId !== 'string') return false;
    if (seen.has(line.productId)) return false;
    seen.add(line.productId);
  }
  return true;
}

function hasSaveShape(value: unknown): value is GameState {
  if (!isRecord(value)) return false;
  if (value.version !== 1) return false;
  if (typeof value.storeId !== 'string' || !STORE_IDS.has(value.storeId)) return false;
  if (typeof value.seed !== 'number' || !Number.isInteger(value.seed) || value.seed < 0 || value.seed > 0xffffffff) return false;
  if (typeof value.day !== 'number' || !Number.isInteger(value.day) || value.day < 1 || value.day > TOTAL_DAYS) return false;
  if (!isNonNegativeInt(value.cash)) return false;
  if (value.status !== 'playing' && value.status !== 'finished') return false;
  if (!Array.isArray(value.eventOrder) || value.eventOrder.length !== TOTAL_DAYS) return false;
  if (!value.eventOrder.every((id) => typeof id === 'string' && EVENT_IDS.has(id))) return false;
  if (new Set(value.eventOrder).size !== TOTAL_DAYS) return false;
  if (!Array.isArray(value.records) || value.records.length > TOTAL_DAYS) return false;

  const store = getStore(value.storeId as StoreId);
  const allowedProducts = new Set<string>(store.products.map((product) => product.id));
  if (!isPriceRecord(value.prices, allowedProducts) || !isCountRecord(value.inventory) || !isCountRecord(value.purchasedToday)) return false;
  if (!value.records.every((record, index) => isDayRecord(record, index + 1, allowedProducts, store.products.length))) return false;

  const recordCount = value.records.length;
  if (value.pendingReceipt !== null) {
    if (typeof value.pendingReceipt !== 'number' || !Number.isInteger(value.pendingReceipt)) return false;
    if (recordCount === 0 || value.pendingReceipt !== recordCount) return false;
  }
  if (value.status === 'finished') {
    if (value.day !== TOTAL_DAYS || recordCount !== TOTAL_DAYS) return false;
    if (value.pendingReceipt !== null && value.pendingReceipt !== TOTAL_DAYS) return false;
  } else {
    if (recordCount >= TOTAL_DAYS) return false;
    if (value.day !== recordCount + 1) return false;
    // 已结算但还没收下小票时，引擎已经把 day 推到下一天并把待确认日留在记录末尾。
    if (value.pendingReceipt !== null && value.pendingReceipt !== recordCount) return false;
  }
  return true;
}

// 按字段比较，JSON 对象的键顺序不影响有效性。
function matchesSave(expected: unknown, actual: unknown): boolean {
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length &&
      expected.every((item, i) => matchesSave(item, actual[i]));
  }
  if (isRecord(expected)) {
    return isRecord(actual) && Object.keys(expected).every(key => matchesSave(expected[key], actual[key]));
  }
  return expected === actual;
}

/** 用原引擎重放每日售价和采购。未收票或终局时不接受额外操作。 */
export function isGameState(value: unknown): value is GameState {
  if (!hasSaveShape(value)) return false;
  let replay = createGame(value.storeId, value.seed);
  const apply = (id: ProductId, price: number, quantity: number) => {
    if (!Number.isInteger(price) || price < MIN_PRICE || price > MAX_PRICE) return false;
    replay = updatePrice(replay, id, price);
    if (quantity === 0) return true;
    const result = buyStock(replay, id, quantity);
    if (!result.ok) return false;
    replay = result.state;
    return true;
  };
  for (const record of value.records) {
    for (const line of record.lines) {
      if (!apply(line.productId, line.price, line.purchasedQty)) return false;
    }
    replay = settleDay(replay);
    if (value.pendingReceipt !== record.day) replay = acknowledgeReceipt(replay);
  }
  if (replay.status === 'playing' && replay.pendingReceipt === null) {
    for (const { id } of getStore(value.storeId).products) {
      if (!apply(id, value.prices[id], value.purchasedToday[id])) return false;
    }
  }
  return matchesSave(replay, value);
}

export type SaveIssue = 'unreadable' | 'conflict' | 'failed';

/** 每个页面保留自己最后一次成功读取或写入的原文，兼容现有 v1 存档。 */
export function openSaveSlot() {
  let expected: string | null = null;
  let saved: GameState | null = null;
  let issue: SaveIssue | null = null;
  try {
    expected = window.localStorage.getItem(SAVE_KEY);
  } catch {
    // 未读到旧档时只允许写入空槽。
    issue = 'unreadable';
  }
  if (expected !== null) {
    try {
      const parsed: unknown = JSON.parse(expected);
      if (isGameState(parsed)) saved = parsed;
    } catch {
      // 损坏的 JSON 按无档处理，仍保留原文以检测后续变化。
    }
  }

  async function write(state: GameState): Promise<SaveIssue | null> {
    const commit = () => {
      if (window.localStorage.getItem(SAVE_KEY) !== expected) return 'conflict' as const;
      const next = JSON.stringify(state);
      window.localStorage.setItem(SAVE_KEY, next);
      expected = next;
      return null;
    };
    try {
      // 同源页面串行执行比较和写入。非安全上下文也保留写前比较。
      return navigator.locks ? await navigator.locks.request(SAVE_KEY, commit) : commit();
    } catch {
      return 'failed';
    }
  }
  return { saved, issue, write };
}

/** 仅用于界面选择新一局的随机种子；规则层会按无符号 32 位整数归一化。 */
export function createUiSeed(): number {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const value = new Uint32Array(1);
      crypto.getRandomValues(value);
      const seed = value[0];
      if (typeof seed === 'number') return seed >>> 0;
    }
  } catch {
    // 某些嵌入式浏览器禁用 Web Crypto，此时才退回时间与 Math.random。
  }
  const timePart = Date.now() >>> 0;
  const randomPart = Math.floor(Math.random() * 0x100000000) >>> 0;
  return (timePart ^ randomPart) >>> 0;
}

export function isKnownProduct(id: string): id is ProductId {
  return PRODUCT_ID_SET.has(id);
}
