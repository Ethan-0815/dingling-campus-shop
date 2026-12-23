/**
 * 跨层契约：纯经营引擎（src/game）与界面层（src/ui）都只依赖本文件。
 * 规则数值已由《项目边界基线 v1.0》冻结，不在实现阶段调整。
 */

export type StoreId = 'drinks' | 'stationery' | 'convenience';

export type ProductId =
  | 'water'
  | 'lemon-tea'
  | 'box-milk'
  | 'gel-pen'
  | 'notebook'
  | 'folder'
  | 'bread'
  | 'bottled-milk'
  | 'chips';

export type EventId =
  | 'sports-meet'
  | 'rain'
  | 'finals-week'
  | 'culture-festival'
  | 'heatwave'
  | 'club-recruitment'
  | 'power-outage'
  | 'cafeteria-closed';

export type EventKind = 'positive' | 'negative' | 'mixed';

export interface ProductConfig {
  id: ProductId;
  storeId: StoreId;
  name: string;
  /** 整数元进价 */
  cost: number;
  /** 整数元建议零售价，也是价格因子的基准 */
  suggestedPrice: number;
  /** 建议价、无事件、随机因子 100% 时的期望需求 */
  baseDemand: number;
}

export interface StoreConfig {
  id: StoreId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  products: readonly ProductConfig[];
}

export interface EventConfig {
  id: EventId;
  name: string;
  kind: EventKind;
  /** 给学生看的一句校园场景说明，不替代实际数值影响 */
  description: string;
  /** 对各店全部商品的合并事件需求倍率 */
  impacts: Record<StoreId, number>;
}

export interface DemandForecast {
  /** min(3, (建议零售价 / 实际售价) ^ 1.8) */
  priceFactor: number;
  /** 随机因子为 100% 时的取整需求（未与库存取小） */
  expectedDemand: number;
  /** 随机因子 90%–110% 的取整需求下界（未与库存取小） */
  minDemand: number;
  /** 随机因子 90%–110% 的取整需求上界（未与库存取小） */
  maxDemand: number;
}

export interface DayProductLine {
  productId: ProductId;
  name: string;
  cost: number;
  suggestedPrice: number;
  price: number;
  unitMargin: number;
  openingStock: number;
  purchasedQty: number;
  stockBeforeSale: number;
  priceFactor: number;
  noisePercent: number;
  /** 沿用同一价格因子和随机因子、但不乘事件的取整需求 */
  noEventDemand: number;
  /** 实际参与销量计算的取整需求 */
  demand: number;
  sold: number;
  leftover: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  /** demand > stockBeforeSale；存在未能满足的需求 */
  stockout: boolean;
}

export interface DayRecord {
  day: number;
  eventId: EventId;
  eventMultiplier: number;
  openingCash: number;
  purchaseSpend: number;
  totalRevenue: number;
  totalCogs: number;
  profit: number;
  closingCash: number;
  inventoryValue: number;
  totalAssets: number;
  lines: DayProductLine[];
}

export interface GameState {
  version: 1;
  storeId: StoreId;
  /** 无符号 32 位整数；决定事件顺序与每日每商品随机因子 */
  seed: number;
  /** 当前营业日，1–7；第 7 天结算后保持 7 */
  day: number;
  cash: number;
  /** 九件商品的键始终齐全；非当前店铺商品不参与经营 */
  prices: Record<ProductId, number>;
  inventory: Record<ProductId, number>;
  /** 今日已确认进货的数量（只增不减） */
  purchasedToday: Record<ProductId, number>;
  /** 本局无放回抽取的 7 个事件，依次对应第 1–7 天 */
  eventOrder: EventId[];
  status: 'playing' | 'finished';
  records: DayRecord[];
  /** 已结算但尚未点“收下”的那一天；刷新仍会恢复该日小票 */
  pendingReceipt: number | null;
}

export interface GameSummary {
  initialCash: number;
  totalRevenue: number;
  totalCogs: number;
  totalProfit: number;
  endingCash: number;
  endingInventoryValue: number;
  endingAssets: number;
}

export type BuyFailureReason =
  | 'insufficient-cash'
  | 'invalid-quantity'
  | 'locked';

export type BuyResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: BuyFailureReason; state: GameState };
