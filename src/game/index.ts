/**
 * 纯规则层唯一稳定入口。UI 只从这里导入契约类型与经营 API。
 * 不包含 React、DOM、存储或任何带副作用的模块。
 */

export type {
  StoreId,
  ProductId,
  EventId,
  EventKind,
  ProductConfig,
  StoreConfig,
  EventConfig,
  DemandForecast,
  DayProductLine,
  DayRecord,
  GameState,
  GameSummary,
  BuyFailureReason,
  BuyResult,
} from './contract';

export { STORES, getStore, getProduct } from './catalog';
export { EVENTS, getEvent } from './events';
export {
  INITIAL_CASH,
  TOTAL_DAYS,
  MIN_PRICE,
  MAX_PRICE,
  computePriceFactor,
  createGame,
  updatePrice,
  buyStock,
  settleDay,
  acknowledgeReceipt,
  getCurrentEvent,
  getEventMultiplier,
  getDemandForecast,
  getInventoryValue,
  getTotalAssets,
  getSummary,
} from './engine';

// 可复现随机工具的稳定导出；不属于界面必须调用的经营 API。
export {
  normalizeSeed,
  getNoisePercent,
  shuffleWithSeed,
  createSeededRandom,
  MIN_NOISE_PERCENT,
  MAX_NOISE_PERCENT,
} from './rng';
