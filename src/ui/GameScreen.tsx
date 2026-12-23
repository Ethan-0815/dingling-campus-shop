import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  getRules,
  getMaxPurchase,
  getDebt,
  endGame,
  toggleClearance,
  MAX_PRICE,
  MIN_PRICE,
  buyStock,
  getCurrentEvent,
  getDemandForecast,
  getEventMultiplier,
  getProduct,
  getStore,
  getTotalAssets,
  getUsedCapacity,
  settleDay,
  updatePrice,
} from '../game/v2';
import type { GameState, ProductConfig, ProductId } from '../game/v2';
import {
  EventGlyph,
  ProductGlyph,
  StoreMark,
  ArrowRightIcon,
  BellIcon,
  BookIcon,
  CheckIcon,
  HomeIcon,
  MinusIcon,
  PlusIcon,
  ReceiptIcon,
  RestartIcon,
  WarningIcon,
} from './icons';
import { EVENT_KIND_VISUALS, STORE_VISUALS } from './theme';
import type { SaveActionV2 } from './storageV2';
import { nearExpiry, Warehouse } from './Warehouse';
import { clampInteger, jiao, multiplier, percentChange, yuan } from './format';
import { instantModal, Modal } from './Modal';
import { ReceiptDialog } from './ReceiptDialog';
import { SummaryView } from './SummaryView';

const MODAL_EXIT_WAIT_MS = 290;

type Tone = 'success' | 'error' | 'info';

interface Feedback {
  seq: number;
  tone: Tone;
  text: string;
}

export interface GameScreenProps {
  state: GameState;
  onStateChange: (next: GameState, action: SaveActionV2) => void;
  readWeek?: (week: number) => Promise<import('../game/v2').DayRecord[]>;
  restored?: boolean;
  onHome: () => void;
  onHelp: () => void;
  onRequestNewGame: () => void;
  storageWarning: React.ReactNode;
}

function DayTrack({ day, finished, duration }: { day: number; finished: boolean; duration: number | null }) {
  const start = Math.floor((day - 1) / 7) * 7;
  return (
    <ol
      className="day-track"
      aria-label={finished ? `本周营业进度：已完成七天` : `本周营业进度：今天是第 ${day} 天`}
    >
      {Array.from({ length: Math.min(7, (duration ?? Infinity) - start) }, (_, index) => {
        const number = start + index + 1;
        const state = finished || number < day ? 'past' : number === day ? 'today' : 'future';
        return (
          <li
            key={number}
            className={`day-step is-${state}`}
            aria-current={state === 'today' ? 'step' : undefined}
          >
            <span className="day-step-number">{state === 'past' ? <CheckIcon size={16} /> : number}</span>
            <span className="day-step-word">
              {state === 'past' ? '已记账' : state === 'today' ? '今天' : '待开张'}
            </span>
            <span className="sr-only">第 {number} 天</span>
          </li>
        );
      })}
    </ol>
  );
}

interface RowProps {
  state: GameState;
  product: ProductConfig;
  disabled: boolean;
  onPriceChange: (productId: ProductId, price: number) => void;
  onBuy: (productId: ProductId, quantity: number) => boolean;
}

function ProductLedgerRow({ state, product, disabled, onPriceChange, onBuy }: RowProps) {
  const uid = useId();
  const price = state.prices[product.id];
  const purchasedToday = state.purchasedToday[product.id];
  const forecast = getDemandForecast(state, product.id);
  const unitMargin = price - product.cost;
  const credit = !!state.rescueDay && state.creditRemaining > 0;
  const budget = credit ? state.creditRemaining : state.cash;
  const maxAffordable = getMaxPurchase(state, product.id, credit);
  const freeSpace = getStore(state.storeId).capacity - getUsedCapacity(state);
  const purchaseDisabled = disabled || freeSpace < product.space;

  const [priceDraft, setPriceDraft] = useState(String(price));
  const cancelPrice = useRef(false);
  const [priceError, setPriceError] = useState('');
  const [qtyDraft, setQtyDraft] = useState('1');
  const [qtyError, setQtyError] = useState('');

  // 引擎售价、日期或店铺变化时，把输入框对齐到真正生效的价格。
  useEffect(() => {
    setPriceDraft(String(price));
    setPriceError('');
  }, [price, state.day, state.storeId]);

  const priceDraftParsed = clampInteger(priceDraft, MIN_PRICE, MAX_PRICE);
  const priceDraftInvalid = priceDraftParsed === null;

  const setPriceFromInput = (value: number) => {
    onPriceChange(product.id, value);
  };

  const commitPrice = () => {
    if (cancelPrice.current) {
      cancelPrice.current = false;
      return;
    }
    const parsed = clampInteger(priceDraft, MIN_PRICE, MAX_PRICE);
    if (parsed === null) {
      const display = priceDraft.trim() === '' ? '空值' : `“${priceDraft.trim()}”`;
      setPriceError(
        `${display}不是有效售价；需为 ${MIN_PRICE}–${MAX_PRICE} 的整数元，已恢复为 ${yuan(price)}，没有写入账本。`,
      );
      setPriceDraft(String(price));
      return;
    }
    setPriceError('');
    setPriceDraft(String(parsed));
    if (parsed !== price) setPriceFromInput(parsed);
  };

  const handlePriceInput = (raw: string) => {
    setPriceDraft(raw);
    setPriceError('');
  };

  const handlePriceKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      cancelPrice.current = true;
      setPriceDraft(String(price));
      setPriceError('');
      event.currentTarget.blur();
    }
  };

  const qtyParsed = clampInteger(qtyDraft, 1, Number.MAX_SAFE_INTEGER);
  const rawCost = qtyParsed === null ? null : product.cost * qtyParsed;
  const totalCost = rawCost !== null && Number.isSafeInteger(rawCost) ? rawCost : null;
  const affordable = totalCost !== null && totalCost * 10 <= budget && qtyParsed! <= maxAffordable;

  const handleQtyInput = (raw: string) => {
    setQtyDraft(raw);
    setQtyError('');
  };

  const normalizeQty = () => {
    const parsed = clampInteger(qtyDraft, 1, Number.MAX_SAFE_INTEGER);
    if (parsed === null) {
      setQtyError('进货数量要是正整数（至少 1 件）；改好之后才能确认进货。');
      return;
    }
    setQtyError('');
    setQtyDraft(String(parsed));
  };

  const handleQtyKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      normalizeQty();
    } else if (event.key === 'Escape') {
      setQtyError('');
      event.currentTarget.blur();
    }
  };

  const confirmBuy = () => {
    if (qtyParsed === null) {
      setQtyError('进货数量要是正整数（至少 1 件）。没有扣款，也没有加库存。');
      return;
    }
    if (totalCost === null) {
      setQtyError('这个数量太大了，请分几次进货。没有扣款，也没有加库存。');
      return;
    }
    const ok = onBuy(product.id, qtyParsed);
    if (ok) {
      setQtyDraft('1');
      setQtyError('');
    }
  };

  const priceButtonDown = () => {
    if (disabled || price <= MIN_PRICE) return;
    setPriceFromInput(price - 1);
  };
  const priceButtonUp = () => {
    if (disabled || price >= MAX_PRICE) return;
    setPriceFromInput(price + 1);
  };

  const qtyButtonDown = () => {
    if (disabled || qtyParsed === null || qtyParsed <= 1) return;
    setQtyError('');
    setQtyDraft(String(qtyParsed - 1));
  };
  const qtyButtonUp = () => {
    if (disabled || qtyParsed === null || maxAffordable <= qtyParsed) return;
    setQtyError('');
    setQtyDraft(String(Math.max(1, qtyParsed + 1)));
  };

  const marginText =
    unitMargin < 0
      ? `低于进价 · 每件亏 ${yuan(Math.abs(unitMargin))}`
      : unitMargin === 0
        ? '刚好保本 · 每件毛利 ¥0'
        : `每件毛利 +${yuan(unitMargin)}`;
  const marginTone = unitMargin < 0 ? 'is-loss' : unitMargin === 0 ? 'is-even' : 'is-positive';

  return (
    <article
      className={`ledger-row${unitMargin < 0 ? ' is-loss-price' : ''}`}
      aria-labelledby={`${uid}-name`}
    >
      <div className="product-cell">
        <ProductGlyph
          productId={product.id}
          size={58}
          className={purchasedToday ? 'has-delivery' : undefined}
        />
        <div className="product-identity">
          <h3 id={`${uid}-name`}>{product.name}</h3>
          <p className="product-prices">
            进价 <strong>{yuan(product.cost)}</strong>
            <span aria-hidden="true">/</span>
            建议价 <strong>{yuan(product.suggestedPrice)}</strong>
          </p>
        </div>
      </div>

      <div className="price-cell">
        <div className="cell-heading">
          <span className="cell-label"><span className="desk-detail">今日</span>售价</span>
          <span className={`margin-chip ${marginTone}`}>
            <span className="desk-detail">{unitMargin < 0 && <WarningIcon size={15} />}{marginText}</span>
            <span className="compact-label">{unitMargin === 0 ? '保本' : unitMargin < 0 ? '每件亏 ' + yuan(-unitMargin) : '毛利 +' + yuan(unitMargin)}</span>
          </span>
        </div>
        <div className="price-control">
          <button
            type="button"
            className="stepper-btn"
            onClick={priceButtonDown}
            disabled={disabled || price <= MIN_PRICE}
            aria-label={`${product.name}售价减 1 元`}
          >
            <MinusIcon size={18} />
          </button>
          <label className="price-input-wrap">
            <span className="price-currency" aria-hidden="true">
              ¥
            </span>
            <input
              type="text"
              inputMode="numeric"
              className="price-input"
              value={priceDraft}
              onChange={(event) => handlePriceInput(event.target.value)}
              onBlur={commitPrice}
              onKeyDown={handlePriceKeyDown}
              disabled={disabled}
              aria-label={`${product.name}今日售价，${MIN_PRICE} 到 ${MAX_PRICE} 的整数元`}
              aria-invalid={priceDraftInvalid || undefined}
              aria-describedby={`${uid}-price-note`}
              autoComplete="off"
              spellCheck={false}
            />
            <span className="price-unit">元</span>
          </label>
          <button
            type="button"
            className="stepper-btn"
            onClick={priceButtonUp}
            disabled={disabled || price >= MAX_PRICE}
            aria-label={`${product.name}售价加 1 元`}
          >
            <PlusIcon size={18} />
          </button>
        </div>
        <p id={`${uid}-price-note`} className="price-note">
          {price > product.suggestedPrice ? '高于建议价，需求可能下降' : '售价 1–99 元，回车或移开焦点生效'}
        </p>
        {priceError && (
          <p className="inline-error" role="alert">
            <WarningIcon size={15} />
            {priceError}
          </p>
        )}
        <div className="forecast" aria-label={`${product.name}需求预测`}>
          <div className="forecast-main">
            <span>
              <span><span className="desk-detail">期望</span>需求</span>
              <strong>{forecast.expectedDemand.toFixed(1)} 件</strong>
            </span>
            <span className="forecast-range">
              <span><span className="desk-detail">需求</span>区间</span>
              <strong>
                {forecast.minDemand}–{forecast.maxDemand} 件
              </strong>
            </span>
          </div>
          <p className="forecast-note">
            <span>
              <span className="desk-detail">市场</span>参考 {yuan(forecast.marketPrice)}<span className="desk-detail"> · 按 {yuan(price)} 估算</span>
            </span>
          </p>
        </div>
      </div>

      <div className="stock-cell">
        <div className="stock-readout">
          <span><span className="desk-detail">现有库存</span><span className="compact-label">库存</span> <strong>{state.inventory[product.id]} 件</strong></span>
          <span><span className="desk-detail">本日已进</span><span className="compact-label">已进</span> <strong>{purchasedToday} 件</strong></span>
          {credit && <strong>紧急额度 {jiao(budget)}</strong>}
        </div>
        <div className="buy-line">
          <span className="buy-prefix"><span className="desk-detail">再进</span><span className="compact-label">进货</span></span>
          <button
            type="button"
            className="stepper-btn stepper-btn--small"
            onClick={qtyButtonDown}
            disabled={purchaseDisabled || qtyParsed === null || qtyParsed <= 1}
            aria-label={`${product.name}进货数量减 1 件`}
          >
            <MinusIcon size={16} />
          </button>
          <label className="qty-input-wrap">
            <input
              type="text"
              inputMode="numeric"
              className="qty-input"
              value={qtyDraft}
              onChange={(event) => handleQtyInput(event.target.value)}
              onBlur={normalizeQty}
              onKeyDown={handleQtyKeyDown}
              disabled={purchaseDisabled}
              aria-label={`${product.name}进货数量，正整数件`}
              aria-invalid={qtyParsed === null || undefined}
              autoComplete="off"
              spellCheck={false}
            />
            <span className="qty-unit">件</span>
          </label>
          <button
            type="button"
            className="stepper-btn stepper-btn--small"
            onClick={qtyButtonUp}
            disabled={purchaseDisabled || qtyParsed === null || maxAffordable <= qtyParsed}
            aria-label={`${product.name}进货数量加 1 件`}
          >
            <PlusIcon size={16} />
          </button>
          <button
            type="button"
            className="btn btn--buy"
            onClick={confirmBuy}
            disabled={purchaseDisabled || qtyParsed === null || totalCost === null}
          >
            <PlusIcon size={17} />
            <span className="buy-copy">
              <span>{credit ? '紧急进货' : '确认进货'}</span>
              {totalCost !== null && <span className="buy-button-cost">· {yuan(totalCost)}</span>}
            </span>
          </button>
        </div>
        {qtyError && (
          <p className="inline-error inline-error--buy" role="alert">
            <WarningIcon size={15} />
            {qtyError}
          </p>
        )}
        <p className={`buy-hint${totalCost !== null && !affordable ? ' is-short' : ''}`}>
          {freeSpace < product.space
            ? freeSpace === 0 ? '仓库已满，暂时不能进货。' : '剩余仓位放不下这件商品。'
            : qtyParsed === null
            ? `请输入正整数件数；可用 ${jiao(budget)}，最多可进 ${maxAffordable} 件。`
            : totalCost === null
              ? '数量过大，请分几次进货。'
              : affordable
                ? <>
                    <span className="desk-detail">{credit ? '赊购后额度' : '进货后'}剩 {jiao(budget - totalCost * 10)}，本次最多进 {maxAffordable} 件。</span>
                    <span className="compact-label">{credit ? '额度余' : '余'} {jiao(budget - totalCost * 10)} · 最多 {maxAffordable} 件</span>
                  </>
                : `本次需 ${yuan(totalCost)}，可用 ${jiao(budget)}，最多可进 ${maxAffordable} 件。${totalCost * 10 > budget ? '还差 ' + jiao(totalCost * 10 - budget) : '仓位不足'}。`}
        </p>
      </div>
    </article>
  );
}

export function GameScreen({
  state,
  onStateChange,
  onHome,
  onHelp,
  onRequestNewGame,
  readWeek,
  restored,
  storageWarning,
}: GameScreenProps) {
  const zeroTitleId = useId();
  const zeroDescId = useId();
  const store = getStore(state.storeId);
  const visual = STORE_VISUALS[store.id];
  const event = getCurrentEvent(state);
  const eventKind = EVENT_KIND_VISUALS[event.kind];
  const eventMultiplier = getEventMultiplier(state);
  const rules = getRules(store.id, state.difficulty);
  const [warehouse, setWarehouse] = useState<'all' | 'urgent' | null>(null);
  const [confirm, setConfirm] = useState<{ id: ProductId; quantity: number } | 'end' | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const position = useRef(0);
  const showWarehouse = (view: 'all' | 'urgent') => {
    position.current = window.scrollY;
    trigger.current = document.activeElement as HTMLElement;
    setWarehouse(view);
  };
  const closeWarehouse = () => {
    setWarehouse(null);
    requestAnimationFrame(() => {
      trigger.current?.focus({ preventScroll: true });
      window.scrollTo(0, position.current);
    });
  };
  const totalAssets = getTotalAssets(state);
  const rescueDaysLeft = Math.min(
    state.rescueDaysRemaining,
    (state.duration ?? Infinity) - state.day + 1,
  );
  const canEdit = state.status === 'playing' && state.pendingReceipt === null;
  const isSummary = state.status !== 'playing' && state.pendingReceipt === null;

  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const feedbackSeq = useRef(0);
  // 每次结算或重开都会换一本日账，旧的进货反馈随之失效。
  useEffect(() => setFeedback(null), [state.day, state.seed, state.status]);
  const [settling, setSettling] = useState(false);
  // 只在本页刚完成结算时展示。读档时已有的小票直接打开。
  const [showResult, setShowResult] = useState(false);
  const settlingRef = useRef(false);
  const [zeroOpen, setZeroOpen] = useState(false);
  const [zeroArming, setZeroArming] = useState(false);
  const zeroTimerRef = useRef<number | null>(null);

  const announce = (tone: Tone, text: string) => {
    feedbackSeq.current += 1;
    setFeedback({ seq: feedbackSeq.current, tone, text });
  };

  // 新的待确认小票出现后解除结算锁，避免连点重复结算。
  useEffect(() => {
    settlingRef.current = false;
    setSettling(false);
  }, [state.pendingReceipt, state.day, state.status]);

  useEffect(
    () => () => {
      if (zeroTimerRef.current !== null) window.clearTimeout(zeroTimerRef.current);
    },
    [],
  );

  const handlePriceChange = (productId: ProductId, price: number) => {
    if (!canEdit) {
      announce('error', '今天的柜台已经锁定，售价没有改动。');
      return;
    }
    try {
      const next = updatePrice(state, productId, price);
      if (next !== state) onStateChange(next, { type: 'price', productId, price });
    } catch {
      announce('error', '这个售价没有保存成功，请重新输入有效价格。');
    }
  };

  const handleBuy = (productId: ProductId, quantity: number, confirmed = false): boolean => {
    const product = getProduct(productId);
    if (!canEdit) {
      const message =
        state.pendingReceipt !== null
          ? '今天的账已锁定：请先收下小票，再继续明天的进货。没有扣款或加库存。'
          : '本局已结束，不能再进货。';
      announce('error', message);
      return false;
    }
    const credit = !!state.rescueDay && state.creditRemaining > 0;
    const result = buyStock(state, productId, quantity, credit);
    if (result.ok && credit && !confirmed) {
      setConfirm({ id: productId, quantity });
      return false;
    }
    if (result.ok) {
      const spent = product.cost * quantity;
      onStateChange(result.state, { type: 'buy', productId, quantity, credit });
      announce(
        'success',
        `已进货：${product.name} × ${quantity} 件，${credit ? '新增欠款' : '花去'} ${yuan(spent)}，柜存 ${jiao(result.state.cash)}。`,
      );
      return true;
    }
    if (result.reason === 'insufficient-cash') {
      const needed = product.cost * quantity;
      announce(
        'error',
        `现金不够：${product.name} × ${quantity} 件需要 ${yuan(needed)}，柜存只有 ${jiao(state.cash)}，还差 ${jiao(needed * 10 - state.cash)}。没有进货，也没有扣款。`,
      );
    } else if (result.reason === 'insufficient-capacity' || result.reason.startsWith('credit')) {
      announce(
        'error',
        (result.reason === 'insufficient-capacity' ? '仓位不足' : '紧急额度不足') +
          '，最多可进 ' +
          result.maxQuantity +
          ' 件。本次没有进货。',
      );
    } else if (result.reason === 'invalid-quantity') {
      announce('error', '进货数量必须是正整数。没有扣款，也没有加库存。');
    } else {
      announce('error', '柜台已锁定，这笔进货没有成功。请先收下待处理的小票。');
    }
    return false;
  };

  const settleNow = () => {
    if (settlingRef.current) return;
    if (state.status !== 'playing' || state.pendingReceipt !== null) {
      announce('error', '现在不能结算：请先收下待处理的小票。');
      return;
    }
    settlingRef.current = true;
    setSettling(true);
    try {
      const next = settleDay(state);
      onStateChange(next, { type: 'settle' });
      setShowResult(!instantModal());
    } catch {
      settlingRef.current = false;
      setSettling(false);
      announce('error', '没能完成今日结算，请再试一次。当前账本没有被改动。');
    }
  };

  const handleOpenShop = () => {
    if (settlingRef.current || zeroArming || !canEdit) return;
    const stockTotal = store.products.reduce((sum, product) => sum + state.inventory[product.id], 0);
    if (stockTotal === 0) {
      setZeroOpen(true);
      return;
    }
    settleNow();
  };

  const handleZeroConfirm = () => {
    setZeroOpen(false);
    setZeroArming(true);
    if (zeroTimerRef.current !== null) window.clearTimeout(zeroTimerRef.current);
    // 先让零库存确认框按同一条路径退场，再打开小票，避免两个模态层抢焦点。
    zeroTimerRef.current = window.setTimeout(
      () => {
        zeroTimerRef.current = null;
        setZeroArming(false);
        settleNow();
      },
      instantModal() ? 0 : MODAL_EXIT_WAIT_MS,
    );
  };

  const receipt = (
    <ReceiptDialog
      state={state}
      onSkipResult={showResult ? () => setShowResult(false) : undefined}
      restored={restored}
      onStateChange={(next) => onStateChange(next, { type: 'acknowledge', day: state.pendingReceipt!.day })}
      storageWarning={storageWarning}
    />
  );

  if (isSummary) {
    return (
      <>
        {storageWarning}
        <SummaryView
          readWeek={readWeek}
          restored={restored}
          state={state}
          onNewSame={onRequestNewGame}
          onGoHome={onHome}
          onOpenHelp={onHelp}
        />
        {receipt}
      </>
    );
  }

  const todayPurchased = store.products.reduce((sum, product) => sum + state.purchasedToday[product.id], 0);
  const controlsDisabled = !canEdit || settling || zeroArming;
  const feedbackIcon =
    feedback?.tone === 'success' ? (
      <CheckIcon size={18} />
    ) : feedback?.tone === 'error' ? (
      <WarningIcon size={18} />
    ) : (
      <ReceiptIcon size={18} />
    );

  return (
    <div
      className="game-screen"
      data-store={store.id}
      style={
        {
          '--accent': visual.accent,
          '--accent-strong': visual.accentStrong,
          '--accent-soft': visual.accentSoft,
          '--accent-soft-deep': visual.accentSoftDeep,
          '--on-accent': visual.onAccent,
        } as CSSProperties
      }
    >
      {state.pendingReceipt === null && storageWarning}
      {warehouse && (
        <Warehouse
          state={state}
          onReturn={closeWarehouse}
          jump={warehouse === 'urgent'}
          toggle={(productId) =>
            onStateChange(toggleClearance(state, productId), { type: 'clearance', productId })
          }
        />
      )}
      <div className="desk-pages" hidden={!!warehouse}>
        <header className="game-header">
          <div className="game-header-inner">
            <div className="game-brand" aria-label="叮铃小店 · 校园经营手账">
              <span className="game-brand-bell" aria-hidden="true">
                <BellIcon size={24} />
              </span>
              <span className="game-brand-words">
                <strong>叮铃小店</strong>
                <small>校园经营手账</small>
              </span>
            </div>
            <nav className="game-nav" aria-label="经营台操作">
              <button
                className="btn btn--topbar depot-link"
                disabled={controlsDisabled}
                onClick={() => showWarehouse('all')}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="21"
                  height="21"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M2 7l10-5 10 5-.5 11-9.5 4-10-4zM2 7l10 4 10-4M12 11v11M7 5l10 4v4" />
                </svg>
                仓库
              </button>
              <button
                type="button"
                className="btn btn--topbar"
                onClick={onHome}
                aria-label="返回首页，保留存档"
              >
                <HomeIcon size={18} />
                回首页
              </button>
              <button type="button" className="btn btn--topbar" onClick={onHelp} aria-label="打开经营手册">
                <BookIcon size={19} />
                经营手册
              </button>
              <button
                type="button"
                className="btn btn--topbar btn--topbar-restart"
                onClick={onRequestNewGame}
                aria-label="重新开局，会先要求确认"
              >
                <RestartIcon size={18} />
                重新开局
              </button>
            </nav>
          </div>
        </header>

        <main className="game-main shop-spread">
          <section className="game-topline" aria-label="店铺与营业进度">
            <div className="shop-identity">
              <StoreMark storeId={store.id} size={60} />
              <div className="shop-identity-words">
                <p className="shop-overline">
                  今日掌柜 · 第 {state.day}
                  {state.duration ? ' / ' + state.duration : ''} 天 ·{' '}
                  {{ easy: '轻松', standard: '标准', hard: '困难' }[state.difficulty]}
                </p>
                <h1>
                  {store.name}
                  <span className="shop-tagline">{store.tagline}</span>
                </h1>
              </div>
            </div>
            <DayTrack duration={state.duration} day={state.day} finished={state.status === 'finished'} />
          </section>

          <section className="counter-board" aria-label="今日校情与柜台资金">
            <article
              key={`${state.day}:${event.id}`}
              className={`event-ticket event-ticket--${event.kind}`}
              style={
                {
                  '--kind-ink': eventKind.ink,
                  '--kind-soft': eventKind.soft,
                  '--kind-bright': eventKind.bright,
                } as CSSProperties
              }
              aria-labelledby="event-ticket-title"
            >
              <div className="event-ticket-main">
                <span className="event-glyph-wrap">
                  <EventGlyph eventId={event.id} kind={event.kind} size={82} />
                </span>
                <div className="event-copy">
                  <div className="event-meta">
                    <span className="event-kicker">今日校情 · 第 {state.day} 天</span>
                    <span className="kind-chip" style={{ background: eventKind.soft, color: eventKind.ink }}>
                      {eventKind.label}
                    </span>
                  </div>
                  <h2 id="event-ticket-title">{event.name}</h2>
                  <p>{event.description}</p>
                </div>
              </div>
              <div className="event-stub">
                <span className="stub-label">本店需求倍率</span>
                <strong className="stub-mult">{multiplier(eventMultiplier)}</strong>
                <span
                  className={`stub-change${eventMultiplier === 1 ? '' : eventMultiplier > 1 ? ' is-up' : ' is-down'}`}
                >
                  {eventMultiplier === 1
                    ? '基础需求不变'
                    : (eventMultiplier > 1 ? '需求上调 ' : '需求下调 ') + percentChange(eventMultiplier)}
                </span>
                <small>今日全部商品适用</small>
              </div>
            </article>

            <aside className="funds-panel" aria-label="柜台资金与资产">
              <div className="funds-top">
                <span className="funds-label">
                  <ReceiptIcon size={18} />
                  柜台现钱
                </span>
                <span className="funds-daytag">第 {String(state.day).padStart(2, '0')} 天</span>
              </div>
              <div className="cash-figure" aria-label={`柜存现金 ${state.cash / 10} 元`}>
                <span className="cash-symbol">¥</span>
                <strong key={state.cash}>{state.cash / 10}</strong>
                <span className="cash-unit">元</span>
              </div>
              <p className="cash-caption">
                {state.rescueDay
                  ? '紧急进货须另行确认，赊购金额会计入欠款。'
                  : '每次确认进货，都会当场从柜台里扣掉现金。'}
              </p>
              <dl className="funds-ledger">
                <div>
                  <dt>今日租金</dt>
                  <dd>{state.rescueDay ? '免租' : jiao(rules.rent)}</dd>
                </div>
                <div>
                  <dt>店铺总资产</dt>
                  <dd>{jiao(totalAssets)}</dd>
                </div>
                <div>
                  <dt>今日已进货</dt>
                  <dd>{todayPurchased} 件</dd>
                </div>
              </dl>
              <div className="funds-foot">
                <span>起始本金 {jiao(state.initialCash)}</span>
                <span className="funds-foot-stamp">现款</span>
              </div>
              {state.rescueDay && (
                <p className="debt-note">
                  自救第 {state.rescueDay} 天 · 含今天还剩 {rescueDaysLeft} 天<br />
                  欠款 {jiao(getDebt(state))} · 销售款先还租再还货款
                </p>
              )}
              {state.batches.some((b) => nearExpiry(b, state.day)) && (
                <button
                  className="near-link"
                  onClick={() => showWarehouse('urgent')}
                  disabled={controlsDisabled}
                >
                  有临期商品，去仓库查看 →
                </button>
              )}
            </aside>
          </section>

          <section className="ledger" aria-labelledby="ledger-title">
            <div className="ledger-heading">
              <h2 id="ledger-title">今日货架</h2>
              <p className="ledger-instruction">
                <span className="desk-detail">校情生效后，需求再随机浮动 ±{rules.noisePercent}%。预计值不保证成交，进货后不可退。</span>
                <span className="compact-label">需求波动 ±{rules.noisePercent}% · 进货后不可退</span>
              </p>
            </div>

            <div
              className={`ledger-feedback${feedback ? ` is-visible is-${feedback.tone}` : ''}`}
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              {feedback && (
                <span className="feedback-content" key={feedback.seq}>
                  <span className="feedback-icon" aria-hidden="true">
                    {feedbackIcon}
                  </span>
                  <span>{feedback.text}</span>
                </span>
              )}
            </div>

            <div className="ledger-rows">
              {store.products.map((product) => (
                <ProductLedgerRow
                  key={state.day + product.id}
                  state={state}
                  product={product}
                  disabled={controlsDisabled}
                  onPriceChange={handlePriceChange}
                  onBuy={handleBuy}
                />
              ))}
            </div>
          </section>

          <section className="checkout-dock" aria-label="开始营业">
            <div className="checkout-ticket">
              <div className="checkout-copy">
                <p>
                  今日已进 <strong>{todayPurchased} 件</strong>，开业后锁定售价和库存。
                </p>
              </div>
              <button
                type="button"
                className="btn btn--open-shop"
                onClick={handleOpenShop}
                disabled={controlsDisabled}
                aria-busy={settling}
              >
                <span className="open-shop-icon" aria-hidden="true">
                  {settling ? <RestartIcon size={25} /> : <BellIcon size={25} />}
                </span>
                <span className="open-shop-words">
                  <strong>{settling ? '正在打烊结账…' : '开始营业'}</strong>
                  <small>打烊后看今日小票</small>
                </span>
                <ArrowRightIcon size={24} />
              </button>
            </div>
          </section>

          <footer className="game-footnote">
            <span>叮铃小店 · {store.name} · 经营手账</span>
            <span>
              本地自动存档 ·{' '}
              {state.duration ? (
                '一局 ' + state.duration + ' 天'
              ) : (
                <button
                  className="btn btn--text"
                  disabled={controlsDisabled}
                  onClick={() => setConfirm('end')}
                >
                  结束无限经营
                </button>
              )}
            </span>
          </footer>
        </main>

        <Modal
          open={zeroOpen}
          onClose={() => setZeroOpen(false)}
          labelledBy={zeroTitleId}
          describedBy={zeroDescId}
          panelClassName="confirm-panel zero-panel"
          closeLabel="返回进货"
          closeOnBackdrop
        >
          <div className="confirm-dialog zero-dialog">
            <span className="confirm-stamp confirm-stamp--zero" aria-hidden="true">
              <WarningIcon size={28} />
            </span>
            <p className="confirm-kicker">今天柜台上还没货</p>
            <h2 id={zeroTitleId}>空着货架，也要开始营业？</h2>
            <p id={zeroDescId} className="confirm-copy">
              五件商品的现有库存都是 <strong>0 件</strong>。今天的销量为 0，销售额和已售成本都是 ¥0。
              {state.rescueDay ? '自救期免租。' : '仍须支付租金 ' + jiao(rules.rent) + '。'}
              {state.day === state.duration || state.rescueDay === 3
                ? '收下最终小票后查看总账。'
                : '收下小票后进入明天。'}
            </p>
            <ul className="zero-points">
              <li>想先备货？关掉这扇窗，继续回到柜台进货或改价。</li>
              <li>确定空店营业？本日销量为 0，开始后当天不能再反悔。</li>
            </ul>
            <div className="confirm-actions">
              <button
                type="button"
                className="btn btn--ink"
                onClick={() => setZeroOpen(false)}
                data-autofocus="true"
              >
                回去进点货
              </button>
              <button type="button" className="btn btn--danger" onClick={handleZeroConfirm}>
                就空店营业
              </button>
            </div>
          </div>
        </Modal>

        <Modal
          open={!!confirm}
          labelledBy="choice-title"
          onClose={() => setConfirm(null)}
          panelClassName="confirm-panel"
        >
          {confirm && (
            <div className="confirm-dialog">
              <h2 id="choice-title">{confirm === 'end' ? '今天就合上账本？' : '确认这笔紧急进货？'}</h2>
              <p className="confirm-copy">
                {confirm === 'end'
                  ? '保留已确认的进货和欠款，今天不再营业或计租。'
                  : getProduct(confirm.id).name +
                    ' × ' +
                    confirm.quantity +
                    ' 件，新增欠款 ' +
                    yuan(confirm.quantity * getProduct(confirm.id).cost) +
                    '。每局只能启用一次，剩余额度今日打烊作废。'}
              </p>
              <div className="confirm-actions">
                <button className="btn btn--outline" onClick={() => setConfirm(null)}>
                  取消
                </button>
                <button
                  className="btn btn--ink"
                  onClick={() => {
                    if (confirm === 'end') onStateChange(endGame(state), { type: 'end' });
                    else handleBuy(confirm.id, confirm.quantity, true);
                    setConfirm(null);
                  }}
                >
                  {confirm === 'end' ? '确认结束' : '确认赊购'}
                </button>
              </div>
            </div>
          )}
        </Modal>
        {receipt}
      </div>
    </div>
  );
}
