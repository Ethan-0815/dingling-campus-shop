import type { EventConfig, EventId } from './contract';

/**
 * 《项目边界基线 v1.0》冻结的 8 个校园事件。
 * impacts 是作用于对应店铺全部商品的“合并事件需求倍率”。
 * 数组顺序也是事件抽取池的基准顺序。
 */
export const EVENTS: readonly EventConfig[] = [
  {
    id: 'sports-meet',
    name: '运动会',
    kind: 'positive',
    description: '校运会在操场开幕，全校都来凑热闹。',
    impacts: { drinks: 1.50, stationery: 1.15, convenience: 1.30 },
  },
  {
    id: 'rain',
    name: '连续降雨',
    kind: 'negative',
    description: '连绵的雨下了一整天，校园路上的脚步少了许多。',
    impacts: { drinks: 0.70, stationery: 0.75, convenience: 0.80 },
  },
  {
    id: 'finals-week',
    name: '期末考试周',
    kind: 'positive',
    description: '期末复习进入冲刺，教室和图书馆灯火通明。',
    impacts: { drinks: 1.10, stationery: 1.60, convenience: 1.15 },
  },
  {
    id: 'culture-festival',
    name: '校园文化节',
    kind: 'positive',
    description: '社团摊位和表演点亮校园，来往的同学格外多。',
    impacts: { drinks: 1.30, stationery: 1.15, convenience: 1.35 },
  },
  {
    id: 'heatwave',
    name: '高温预警',
    kind: 'mixed',
    description: '热浪席卷校园，冷饮成了抢手货，愿意逛文具店的同学变少了。',
    impacts: { drinks: 1.60, stationery: 0.80, convenience: 1.20 },
  },
  {
    id: 'club-recruitment',
    name: '社团招新周',
    kind: 'positive',
    description: '社团招新摊位一字排开，校园里热闹又忙碌。',
    impacts: { drinks: 1.15, stationery: 1.40, convenience: 1.20 },
  },
  {
    id: 'power-outage',
    name: '停电检修',
    kind: 'negative',
    description: '教学区临时停电检修，小店里的照明和冰柜都受了影响。',
    impacts: { drinks: 0.75, stationery: 0.90, convenience: 0.70 },
  },
  {
    id: 'cafeteria-closed',
    name: '食堂停餐',
    kind: 'mixed',
    description: '食堂暂停供餐，便利店的简餐被抢购，文具店也少了一些客流。',
    impacts: { drinks: 1.10, stationery: 0.95, convenience: 1.50 },
  },
];

const EVENT_BY_ID: ReadonlyMap<EventId, EventConfig> = new Map(
  EVENTS.map((event) => [event.id, event]),
);

/** 按 id 取事件配置；运行时传入未知 id 时显式抛错。 */
export function getEvent(eventId: EventId): EventConfig {
  const event = EVENT_BY_ID.get(eventId);
  if (!event) {
    throw new RangeError(`未知事件：${String(eventId)}`);
  }
  return event;
}
