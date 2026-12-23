import { describe, expect, it } from 'vitest';
import {
  EVENTS,
  MAX_NOISE_PERCENT,
  MIN_NOISE_PERCENT,
  STORES,
  createSeededRandom,
  getNoisePercent,
  normalizeSeed,
  shuffleWithSeed,
} from './index';

const PRODUCT_IDS = STORES.flatMap((store) => store.products.map((product) => product.id));

describe('种子与可复现洗牌', () => {
  it('normalizeSeed 将输入归一化为 uint32，0 保持有效', () => {
    expect(normalizeSeed(0)).toBe(0);
    expect(normalizeSeed(-0)).toBe(0);
    expect(normalizeSeed(42)).toBe(42);
    expect(normalizeSeed(12.9)).toBe(12);
    expect(normalizeSeed(-1)).toBe(0xffff_ffff);
    expect(normalizeSeed(0x1_0000_0000)).toBe(0);
    expect(normalizeSeed(0x1_0000_0007)).toBe(7);
    expect(normalizeSeed(Number.NaN)).toBe(0);
    expect(normalizeSeed(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('同一个 seed 总是得到同一个洗牌结果，且不修改输入', () => {
    const input = EVENTS.map((event) => event.id);
    const original = input.slice();
    for (const seed of [0, 1, 8, 13, 0xffff_ffff, -1]) {
      const first = shuffleWithSeed(input, seed);
      const second = shuffleWithSeed(input, seed);
      expect(first).toEqual(second);
      expect(first).not.toBe(second);
      expect(first.slice().sort()).toEqual(input.slice().sort());
      expect(new Set(first).size).toBe(input.length);
    }
    expect(input).toEqual(original);
    expect(shuffleWithSeed(input, 1)).not.toEqual(shuffleWithSeed(input, 2));
  });

  it('Mulberry32 局部实例结果确定、落在 [0,1)，不同 seed 序列不同且不共享状态', () => {
    const a = createSeededRandom(0);
    const b = createSeededRandom(0);
    const c = createSeededRandom(1);
    const sequenceA = Array.from({ length: 32 }, () => a());
    const sequenceB = Array.from({ length: 32 }, () => b());
    const sequenceC = Array.from({ length: 32 }, () => c());
    expect(sequenceA).toEqual(sequenceB);
    expect(sequenceA).not.toEqual(sequenceC);
    for (const value of [...sequenceA, ...sequenceC]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    // 交错调用两个 seed 不改变各自序列；不存在可被其它调用污染的模块级随机状态。
    const d1 = createSeededRandom(7);
    const d2 = createSeededRandom(7);
    const one = d1();
    d2();
    expect(d1()).toBe(d2());
    expect(createSeededRandom(7)()).toBe(one);
  });
});

describe('每日每商品销量扰动', () => {
  it('相同 (seed, day, productId) 永远得到同一个整数，且对任意调用顺序无状态', () => {
    const product = PRODUCT_IDS[0]!;
    const baseline = getNoisePercent(20261223, 1, product);
    const seeds = [0, 1, 42, 20261223, 0xffff_ffff];
    const recorded = new Map<string, number>();
    for (const seed of seeds) {
      for (let day = 1; day <= 7; day += 1) {
        for (const id of PRODUCT_IDS) {
          recorded.set(`${seed}|${day}|${id}`, getNoisePercent(seed, day, id));
        }
      }
    }
    expect(getNoisePercent(20261223, 1, product)).toBe(baseline);
    expect(getNoisePercent(20261223, 1, product)).toBe(getNoisePercent(20261223, 1, product));
    // 改变所有调用的顺序重新计算（日期、商品、种子全部反向），结果仍逐项一致。
    for (const seed of [...seeds].reverse()) {
      for (let day = 7; day >= 1; day -= 1) {
        for (const id of [...PRODUCT_IDS].reverse()) {
          expect(getNoisePercent(seed, day, id)).toBe(recorded.get(`${seed}|${day}|${id}`));
        }
      }
    }
  });

  it('所有日期、商品、边界 seed 下都是 90..110 的整数', () => {
    const seeds = [0, 1, 2, 3, 7, 42, 100, 255, 1024, 65535, 20261223, 0x7fff_ffff, 0xffff_ffff];
    for (const seed of seeds) {
      for (let day = 1; day <= 7; day += 1) {
        for (const id of PRODUCT_IDS) {
          const value = getNoisePercent(seed, day, id);
          expect(Number.isInteger(value)).toBe(true);
          expect(value).toBeGreaterThanOrEqual(MIN_NOISE_PERCENT);
          expect(value).toBeLessThanOrEqual(MAX_NOISE_PERCENT);
        }
      }
    }
  });

  it('(seed, day, productId) 三个输入都实际影响扰动，且不是固定常量', () => {
    const seed = 314159;
    const day = 3;
    const byProduct = PRODUCT_IDS.map((id) => getNoisePercent(seed, day, id));
    expect(new Set(byProduct).size).toBeGreaterThan(1);
    expect(getNoisePercent(seed, day + 1, PRODUCT_IDS[0]!)).not.toBe(byProduct[0]);
    expect(getNoisePercent(seed + 1, day, PRODUCT_IDS[0]!)).not.toBe(byProduct[0]);

    let changedByDay = 0;
    let changedBySeed = 0;
    for (let sampleSeed = 0; sampleSeed < 128; sampleSeed += 1) {
      if (getNoisePercent(sampleSeed, 1, PRODUCT_IDS[0]!) !== getNoisePercent(sampleSeed, 2, PRODUCT_IDS[0]!)) {
        changedByDay += 1;
      }
      if (getNoisePercent(sampleSeed, 1, PRODUCT_IDS[0]!) !== getNoisePercent(sampleSeed + 1, 1, PRODUCT_IDS[0]!)) {
        changedBySeed += 1;
      }
    }
    expect(changedByDay).toBeGreaterThan(90);
    expect(changedBySeed).toBeGreaterThan(90);
  });

  it('大样本均匀覆盖全部 21 个整数百分比，且频数大致均衡', () => {
    const counts = new Map<number, number>();
    for (let i = MIN_NOISE_PERCENT; i <= MAX_NOISE_PERCENT; i += 1) {
      counts.set(i, 0);
    }
    const samples = 8192;
    for (let seed = 0; seed < samples; seed += 1) {
      const value = getNoisePercent(seed, 1, 'water');
      expect(counts.has(value)).toBe(true);
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const frequencies = [...counts.values()];
    expect(new Set(counts.keys()).size).toBe(21);
    expect(Math.min(...frequencies)).toBeGreaterThan(0);
    const expectedMean = samples / 21;
    // 固定确定性样本的松紧适中的均衡检查；不依赖任何外部随机或时序。
    expect(Math.max(...frequencies)).toBeLessThan(expectedMean * 1.25);
    expect(Math.min(...frequencies)).toBeGreaterThan(expectedMean * 0.75);
  });

  it('不同商品、不同日期的扰动流基本独立（不锁步、不共享同一结果）', () => {
    let bothHigh = 0;
    let firstHigh = 0;
    let secondHigh = 0;
    const samples = 4096;
    for (let seed = 0; seed < samples; seed += 1) {
      const a = getNoisePercent(seed, 1, 'water') > 100;
      const b = getNoisePercent(seed, 1, 'lemon-tea') > 100;
      if (a) firstHigh += 1;
      if (b) secondHigh += 1;
      if (a && b) bothHigh += 1;
    }
    const pA = firstHigh / samples;
    const pB = secondHigh / samples;
    const pBoth = bothHigh / samples;
    // 近似独立时 P(A且B)≈P(A)P(B)；给确定性样本留宽裕容差，只排除明显锁步或相同流。
    expect(Math.abs(pBoth - pA * pB)).toBeLessThan(0.06);
    expect(Math.abs(pA - pB)).toBeLessThan(0.08);

    let equalCount = 0;
    for (let seed = 0; seed < 512; seed += 1) {
      if (getNoisePercent(seed, 1, 'water') === getNoisePercent(seed, 1, 'lemon-tea')) {
        equalCount += 1;
      }
    }
    expect(equalCount).toBeLessThan(70);
    expect(equalCount).toBeGreaterThan(0);
  });
});
