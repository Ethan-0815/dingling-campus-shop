import type { EventKind, StoreId } from '../game/v2';

export interface StoreVisual {
  /** 用于色块、插画、边框的店铺识别色。 */
  accent: string;
  accentStrong: string;
  accentSoft: string;
  accentSoftDeep: string;
  /** 深色识别底上的暖浅文字。 */
  onAccent: string;
  /** 店铺门面插画里的第二点缀色。 */
  second: string;
  windowBg: string;
  facade: string;
}

export const STORE_VISUALS: Record<StoreId, StoreVisual> = {
  drinks: {
    accent: '#2856C7',
    accentStrong: '#1E43A6',
    accentSoft: '#DDE6FF',
    accentSoftDeep: '#C6D5FF',
    onAccent: '#FFF9E3',
    second: '#F3B93F',
    windowBg: '#D8E8F3',
    facade: '#F8EDD1',
  },
  stationery: {
    accent: '#E8522F',
    accentStrong: '#B53822',
    accentSoft: '#FFE1D3',
    accentSoftDeep: '#FFC8B1',
    onAccent: '#FFF9E3',
    second: '#2856C7',
    windowBg: '#FFE8C8',
    facade: '#F9ECD5',
  },
  convenience: {
    accent: '#2E8B6C',
    accentStrong: '#1C6B53',
    accentSoft: '#D9F0DF',
    accentSoftDeep: '#B9E1C9',
    onAccent: '#FFF9E3',
    second: '#F3B93F',
    windowBg: '#DCEDDC',
    facade: '#F7EFD2',
  },
  fruit: {
    accent: '#CF405D',
    accentStrong: '#A22F46',
    accentSoft: '#FFE0DC',
    accentSoftDeep: '#FFBBAB',
    onAccent: '#FFF9E3',
    second: '#F9C946',
    windowBg: '#E3F1CC',
    facade: '#FFE8C9',
  },
  books: {
    accent: '#76579C',
    accentStrong: '#544179',
    accentSoft: '#E8E2F7',
    accentSoftDeep: '#D5C6F0',
    onAccent: '#FFF9E3',
    second: '#FFCB56',
    windowBg: '#FCE6C4',
    facade: '#F6EDDA',
  },
};

export interface KindVisual {
  label: '正向' | '负向' | '混合';
  ink: string;
  soft: string;
  bright: string;
}

export const EVENT_KIND_VISUALS: Record<EventKind, KindVisual> = {
  positive: {
    label: '正向',
    ink: '#175C47',
    soft: '#D8EEDD',
    bright: '#2E8B6C',
  },
  negative: {
    label: '负向',
    ink: '#A3321B',
    soft: '#FFE1D3',
    bright: '#E8522F',
  },
  mixed: {
    label: '混合',
    ink: '#644800',
    soft: '#FCE7A4',
    bright: '#F3B93F',
  },
};
