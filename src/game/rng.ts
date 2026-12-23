/**
 * 纯函数式随机工具：
 * - 事件顺序：用局部状态的 Mulberry32 做可复现 Fisher–Yates 洗牌；
 * - 每日销量扰动：无状态哈希 (seed, day, productId)，不依赖调用顺序或全局状态。
 * 所有结果只由输入决定，不使用 Math.random。
 */

export const MIN_NOISE_PERCENT = 90;
export const MAX_NOISE_PERCENT = 110;
/** 含首尾端点的整数取值数量：90..110 共 21 个。 */
export const NOISE_PERCENT_COUNT = MAX_NOISE_PERCENT - MIN_NOISE_PERCENT + 1;

const UINT32_RANGE = 0x1_0000_0000;

/** 任意 number 归一化为无符号 32 位整数；0 是有效种子。 */
export function normalizeSeed(seed: number): number {
  return seed >>> 0;
}

/**
 * Mulberry32：每次调用返回 [0, 1) 的伪随机数。
 * 状态完全封装在本函数实例的闭包里，创建多个实例互不影响。
 */
export function createSeededRandom(seed: number): () => number {
  let state = normalizeSeed(seed);
  return function nextRandom(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / UINT32_RANGE;
  };
}

/** 返回洗牌后的新数组，不修改输入；同一个 seed 总是得到同一个排列。 */
export function shuffleWithSeed<T>(items: readonly T[], seed: number): T[] {
  const random = createSeededRandom(seed);
  const shuffled = items.slice();
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const current = shuffled[i] as T;
    shuffled[i] = shuffled[j] as T;
    shuffled[j] = current;
  }
  return shuffled;
}

/** MurmurHash3 的 32 位雪崩终混函数。 */
function avalanche32(value: number): number {
  let hash = value >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/** 与对象身份、遍历顺序无关的稳定字符串哈希（FNV-1a + 终混）。 */
function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return avalanche32(hash);
}

/**
 * 某局、某营业日、某商品的独立随机扰动百分比，整数且落在 90..110。
 * 纯函数：相同参数永远相同；不同参数不会消耗或改写任何共享状态。
 */
export function getNoisePercent(seed: number, day: number, productId: string): number {
  const seedHash = avalanche32(normalizeSeed(seed) ^ 0x9e3779b9);
  const dayHash = avalanche32(Math.imul(day >>> 0, 0x85ebca6b) ^ 0x27d4eb2f);
  const productHash = hashString(productId);
  // 三层输入各自终混后再组合；最后再雪崩一次，避免低位偏差直接进入取模。
  const combined = avalanche32((seedHash ^ (dayHash + 0x9e3779b9)) >>> 0);
  const hash = avalanche32((combined ^ productHash) >>> 0);
  return MIN_NOISE_PERCENT + (hash % NOISE_PERCENT_COUNT);
}
