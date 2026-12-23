import type { EventKind, GameState } from '../game';
import { getEvent } from '../game';

const amountFormatter = new Intl.NumberFormat('zh-CN', {
  maximumFractionDigits: 1,
});

/** 单价用元，清仓精确到角；统一保留千分位，避免长数字难读。 */
export function yuan(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const abs = amountFormatter.format(Math.abs(safe));
  return safe < 0 ? `−¥${abs}` : `¥${abs}`;
}

export const jiao = (amount: number) => yuan(amount / 10);
export const signedJiao = (amount: number) => signedYuan(amount / 10);

/** 盈亏用显式正负号，颜色之外还有文字和符号。 */
export function signedYuan(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (safe > 0) return `+¥${amountFormatter.format(safe)}`;
  if (safe < 0) return `−¥${amountFormatter.format(Math.abs(safe))}`;
  return '¥0';
}

export function profitWord(value: number): string {
  if (value > 0) return '盈利';
  if (value < 0) return '亏损';
  return '持平';
}

/** 2 位小数足够看清价格因子，同时避免把界面变成计算器。 */
export function decimal(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '0';
  return value.toFixed(digits);
}

export function multiplier(value: number): string {
  if (!Number.isFinite(value)) return '×0';
  return `×${value.toFixed(2)}`;
}

export function percentInteger(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `${value}%`;
}

export function percentChange(multiplierValue: number): string {
  const pct = Math.round((multiplierValue - 1) * 100);
  if (pct > 0) return `+${pct}%`;
  if (pct < 0) return `−${Math.abs(pct)}%`;
  return '0%';
}

export function kindLabel(kind: EventKind): string {
  if (kind === 'positive') return '正向';
  if (kind === 'negative') return '负向';
  return '混合';
}

export function dayLabel(day: number, total = 7): string {
  return `第 ${day} / ${total} 天`;
}

/** 供界面语义文案读取已记录事件；不参与任何规则计算。 */
export function recordedEventName(state: GameState, day: number): string {
  const record = state.records.find((item) => item.day === day);
  return record ? getEvent(record.eventId).name : '未记录';
}

export function clampInteger(raw: string | number, min: number, max: number): number | null {
  const text = typeof raw === 'number' ? String(raw) : raw.trim();
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < min || value > max) return null;
  return value;
}
