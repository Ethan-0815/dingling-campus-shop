/** 商品单价、市场价、单件毛利为元。现金、采购流水 cost 与全部汇总金额为整数角。 */
export type StoreId = 'drinks' | 'stationery' | 'convenience' | 'fruit' | 'books';
export type ProductId =
  | 'water'
  | 'lemon-tea'
  | 'box-milk'
  | 'cola'
  | 'sports-drink'
  | 'gel-pen'
  | 'notebook'
  | 'folder'
  | 'eraser'
  | 'correction-tape'
  | 'bread'
  | 'bottled-milk'
  | 'chips'
  | 'instant-noodles'
  | 'chocolate'
  | 'apple'
  | 'banana'
  | 'orange'
  | 'grapes'
  | 'strawberry'
  | 'textbook'
  | 'novel'
  | 'comic'
  | 'magazine'
  | 'workbook';
export type EventId =
  | 'sports-meet'
  | 'rain'
  | 'finals-week'
  | 'culture-festival'
  | 'heatwave'
  | 'club-recruitment'
  | 'power-outage'
  | 'cafeteria-closed'
  | 'registration-day'
  | 'reading-festival'
  | 'spring-trip'
  | 'boarding-weekend';
export type EventKind = 'positive' | 'negative' | 'mixed';
export type Difficulty = 'easy' | 'standard' | 'hard';
export type Duration = 7 | 14 | 30 | null;
export type EndReason = 'duration' | 'bankruptcy' | 'voluntary' | null;
export interface ProductConfig {
  id: ProductId;
  storeId: StoreId;
  name: string;
  cost: number;
  suggestedPrice: number;
  baseDemand: number;
  priceElasticity: number;
  maxPrice: number;
  shelfLife: number | null;
  space: number;
}
export interface StoreConfig {
  id: StoreId;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  capacity: number;
  products: readonly ProductConfig[];
}
export interface EventConfig {
  id: EventId;
  name: string;
  kind: EventKind;
  description: string;
  impacts: Record<StoreId, number>;
  productDemand?: Partial<Record<ProductId, number>>;
  productPrice?: Partial<Record<ProductId, number>>;
}
export interface DemandForecast {
  marketPrice: number;
  priceFactor: number;
  expectedDemand: number;
  minDemand: number;
  maxDemand: number;
}
export interface StockBatch {
  id: string;
  productId: ProductId;
  quantity: number;
  arrivedDay: number;
  expiresDay: number | null;
}
export interface PurchaseEntry {
  productId: ProductId;
  quantity: number;
  credit: boolean;
  cost: number;
}
export type AchievementId =
  'opening-day' | 'record-profit' | 'precise-order' | 'no-spoilage' | 'comeback';
export interface DayProductLine {
  productId: ProductId;
  name: string;
  cost: number;
  suggestedPrice: number;
  marketPrice: number;
  price: number;
  clearancePrice: number | null;
  unitMargin: number;
  openingStock: number;
  purchasedQty: number;
  creditPurchasedQty: number;
  stockBeforeSale: number;
  priceFactor: number;
  noisePercent: number;
  noEventDemand: number;
  demand: number;
  clearanceDemand: number;
  sold: number;
  clearanceSold: number;
  leftover: number;
  spoiled: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  stockout: boolean;
}
export interface DayRecord {
  day: number;
  eventId: EventId;
  eventMultiplier: number;
  openingCash: number;
  purchaseSpend: number;
  creditSpend: number;
  totalRevenue: number;
  totalCogs: number;
  spoilageCost: number;
  rentDue: number;
  rentPaid: number;
  debtPayment: number;
  openingDebt: number;
  newRentDebt: number;
  rentRepaid: number;
  creditRepaid: number;
  profit: number;
  closingCash: number;
  inventoryValue: number;
  totalAssets: number;
  debt: number;
  netAssets: number;
  lines: DayProductLine[];
  purchases: PurchaseEntry[];
  clearanceProductIds: ProductId[];
  achievements: AchievementId[];
  rescueDay: number | null;
}
export interface GameTotals {
  totalRevenue: number;
  totalCogs: number;
  totalProfit: number;
  totalRent: number;
  totalSpoilage: number;
  totalDebtRepaid: number;
  daysOperated: number;
}
export interface GameState {
  version: 2;
  storeId: StoreId;
  seed: number;
  duration: Duration;
  difficulty: Difficulty;
  day: number;
  initialCash: number;
  cash: number;
  prices: Record<ProductId, number>;
  inventory: Record<ProductId, number>;
  purchasedToday: Record<ProductId, number>;
  batches: StockBatch[];
  clearance: Record<ProductId, boolean>;
  eventOrder: EventId[];
  status: 'playing' | 'finished' | 'bankrupt';
  endReason: EndReason;
  purchases: PurchaseEntry[];
  bestProfit: number | null;
  noSpoilageDays: number;
  pendingReceipt: DayRecord | null;
  totals: GameTotals;
  debtRent: number;
  debtCredit: number;
  rescueDay: number | null;
  rescueDaysRemaining: number;
  creditUsed: boolean;
  creditLimit: number;
  creditRemaining: number;
  achievements: AchievementId[];
}
export interface GameSummary {
  initialCash: number;
  totalRevenue: number;
  totalCogs: number;
  totalProfit: number;
  totalRent: number;
  totalSpoilage: number;
  endingCash: number;
  endingInventoryValue: number;
  endingAssets: number;
  debt: number;
  netAssets: number;
  daysOperated: number;
  endReason: EndReason;
}
export type BuyFailureReason =
  | 'insufficient-cash'
  | 'invalid-quantity'
  | 'locked'
  | 'insufficient-capacity'
  | 'credit-unavailable'
  | 'credit-limit';
export type BuyResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: BuyFailureReason; state: GameState; maxQuantity: number };
