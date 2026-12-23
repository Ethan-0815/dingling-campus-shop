import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { STORES, getStore, getRules, getInventoryValue } from '../game/v2';
import type { Difficulty, Duration, GameState, StoreId } from '../game/v2';
import { Shopfront } from './Shopfront';
import { ProductGlyph, StoreMark, ArrowRightIcon, BellIcon, BookIcon, CheckIcon, ReceiptIcon } from './icons';
import { STORE_VISUALS } from './theme';
import { jiao } from './format';
import './home2.css';

const difficultyLabels = { easy: '轻松', standard: '标准', hard: '困难' } as const;

export interface StartScreenProps {
  saved: GameState | null;
  selectedStoreId: StoreId;
  onSelectStore: (storeId: StoreId) => void;
  onContinue: () => void;
  onStartNew: (storeId: StoreId, duration: Duration, difficulty: Difficulty) => void;
  onOpenHelp: () => void;
  playIntro: boolean;
  storageWarning: React.ReactNode;
  legacy?: React.ReactNode;
}

export function StartScreen({
  saved,
  selectedStoreId,
  onSelectStore,
  onContinue,
  onStartNew,
  onOpenHelp,
  playIntro,
  storageWarning,
  legacy,
}: StartScreenProps) {
  const selectedStore = getStore(selectedStoreId);
  const selectedVisual = STORE_VISUALS[selectedStoreId];
  const savedStore = saved ? getStore(saved.storeId) : null;
  const savedVisual = savedStore ? STORE_VISUALS[savedStore.id] : null;
  const [introPlaying, setIntroPlaying] = useState(playIntro);
  const [duration, setDuration] = useState<Duration>(7);
  const [difficulty, setDifficulty] = useState<Difficulty>('standard');
  const ticketRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!playIntro) return;
    // 首屏只编排一次：门面、招牌、铃铛各自落位后，把动画类摘掉。
    const timer = window.setTimeout(() => setIntroPlaying(false), 1100);
    return () => window.clearTimeout(timer);
  }, [playIntro]);

  const handleTicketKeyDown = (index: number, event: KeyboardEvent<HTMLButtonElement>) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (index + 1) % STORES.length;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (index - 1 + STORES.length) % STORES.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = STORES.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    onSelectStore(STORES[nextIndex].id);
    window.requestAnimationFrame(() => ticketRefs.current[nextIndex]?.focus());
  };

  const { initialCash, rent, noisePercent } = getRules(selectedStoreId, difficulty);
  const startLabel = saved ? '用所选新店重新开局' : `领 ${initialCash / 10} 元，开店`;

  return (
    <div
      className={`start-screen${introPlaying ? ' start-screen--intro' : ''}`}
      data-store={selectedStoreId}
      style={
        {
          '--accent': selectedVisual.accent,
          '--accent-strong': selectedVisual.accentStrong,
          '--accent-soft': selectedVisual.accentSoft,
          '--accent-soft-deep': selectedVisual.accentSoftDeep,
          '--on-accent': selectedVisual.onAccent,
        } as CSSProperties
      }
    >
      <header className="home-masthead">
        <div className="brand-lockup" aria-label="叮铃小店 · 校园经营手账">
          <span className="brand-bell" aria-hidden="true">
            <BellIcon size={27} />
          </span>
          <span className="brand-words">
            <span className="brand-name">叮铃小店</span>
            <span className="brand-sub">校园经营手账</span>
          </span>
        </div>
        <div className="masthead-side">
          <span className="masthead-folio" aria-hidden="true">
            第二版 · 开店筹备
          </span>
          <button type="button" className="btn btn--text btn--help" onClick={onOpenHelp}>
            <BookIcon size={20} />
            先翻翻经营手册
          </button>
        </div>
      </header>

      {storageWarning}

      <main className="home-main">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="hero-kicker">
              校园经营手账
            </p>
            <div className="hero-title-row">
              <h1 id="hero-title" className="hero-title">
                叮铃小店
              </h1>
              <span className="hero-seal" aria-hidden="true">
                开张
                <br />
                大吉
              </span>
            </div>
            <p className="hero-lead">{duration === null ? '不限天数' : `${duration} 天`}，{initialCash / 10} 元，一间校园小店。</p>
          </div>
          <div className="hero-art">
            <div className="hero-art-frame">
              <Shopfront store={selectedStore} />
            </div>
          </div>
          <section className="home-plan" aria-label="本局安排">
            <fieldset className="plan-group">
              <legend>经营时长</legend>
              <div className="plan-options">
                {([7, 14, 30, null] as const).map(days => (
                  <button key={days ?? 'endless'} type="button" aria-pressed={duration === days}
                    onClick={() => setDuration(days)}>
                    {days === null ? '无限经营' : `${days} 天`}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="plan-group">
              <legend>经营难度</legend>
              <div className="plan-options">
                {(['easy', 'standard', 'hard'] as const).map(level => (
                  <button key={level} type="button" aria-pressed={difficulty === level}
                    onClick={() => setDifficulty(level)}>
                    {difficultyLabels[level]}
                  </button>
                ))}
              </div>
            </fieldset>
            <p className="plan-note" aria-live="polite">
              <span>本金 <b>{jiao(initialCash)}</b></span>
              <span>日租 <b>{jiao(rent)}</b></span>
              <span>客流波动 <b>±{noisePercent}%</b></span>
            </p>
          </section>
        </section>

        {saved && savedStore && savedVisual && (
          <section
            className="saved-docket"
            aria-label={`上次的存档：${savedStore.name}${saved.status !== 'playing' ? '已打烊' : `第 ${saved.day} 天`}`}
            style={
              {
                '--accent': savedVisual.accent,
                '--accent-strong': savedVisual.accentStrong,
                '--accent-soft': savedVisual.accentSoft,
              } as CSSProperties
            }
          >
            <div className="saved-docket-main">
              <span className="saved-docket-mark">
                <ReceiptIcon size={25} />
              </span>
              <div className="saved-docket-title">
                <span className="saved-overline">上次写到 · {difficultyLabels[saved.difficulty]} · {saved.duration === null ? '无限经营' : `${saved.duration} 天`}</span>
                <h2>
                  {savedStore.name}
                  <span className="saved-dot" aria-hidden="true">
                    ·
                  </span>
                  {saved.status !== 'playing' ? saved.status === 'bankrupt' ? '破产结算' : '已结账' : `第 ${saved.day} 天`}
                </h2>
                {saved.pendingReceipt !== null && (
                  <span className="saved-pending">第 {saved.pendingReceipt.day} 天的小票还没收下</span>
                )}
              </div>
              <dl className="saved-facts">
                <div>
                  <dt>柜存现金</dt>
                  <dd>{jiao(saved.cash)}</dd>
                </div>
                <div>
                  <dt>库存进价</dt>
                  <dd>{jiao(getInventoryValue(saved))}</dd>
                </div>
                <div>
                  <dt>已记营业日</dt>
                  <dd>
                    {saved.totals.daysOperated}
                    <span className="denominator"> / {saved.duration ?? '∞'}</span>
                  </dd>
                </div>
              </dl>
            </div>
            <button type="button" className="btn btn--paper saved-cta" onClick={onContinue}>
              {saved.pendingReceipt ? '查看待收小票' : saved.status !== 'playing' ? '查看上局总结' : '继续经营'}
              <ArrowRightIcon size={23} />
            </button>
          </section>
        )}

        <section className="store-picker" aria-labelledby="picker-title">
          <div className="picker-heading">
            <div>
              <h2 id="picker-title">今天，想开哪一间？</h2>
            </div>
            <p className="picker-note">
              {saved
                ? '选店不影响当前存档，确认重新开局后才会覆盖。'
                : '看校情、定售价、备好货，再开门迎客。价格单位为元。'}
            </p>
          </div>

          <div className="store-tickets" role="radiogroup" aria-labelledby="picker-title">
            {STORES.map((store, index) => {
              const visual = STORE_VISUALS[store.id];
              const selected = store.id === selectedStoreId;
              return (
                <button
                  key={store.id}
                  ref={(element) => {
                    ticketRefs.current[index] = element;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  className={`store-ticket${selected ? ' is-selected' : ''}`}
                  data-store={store.id}
                  onClick={() => onSelectStore(store.id)}
                  onKeyDown={(event) => handleTicketKeyDown(index, event)}
                  style={
                    {
                      '--ticket-accent': visual.accent,
                      '--ticket-accent-strong': visual.accentStrong,
                      '--ticket-soft': visual.accentSoft,
                      '--ticket-soft-deep': visual.accentSoftDeep,
                      '--ticket-on-accent': visual.onAccent,
                    } as CSSProperties
                  }
                >
                  <span className="ticket-stub" aria-hidden="true">
                    <span className="ticket-stub-no">{String(index + 1).padStart(2, '0')}</span>
                    <StoreMark storeId={store.id} size={46} />
                  </span>
                  <span className="ticket-body">
                    <span className="ticket-head">
                      <span className="ticket-title">
                        <span className="ticket-name">{store.name}</span>
                        <span className="ticket-tagline">{store.tagline}</span>
                      </span>
                    </span>
                    <span className="ticket-goods" aria-label={`${store.name}的五件商品`}>
                      {store.products.map((product) => (
                        <span className="ticket-good" key={product.id}>
                          <ProductGlyph productId={product.id} size={34} />
                          <span className="ticket-good-words">
                            <span className="ticket-good-name">{product.name}</span>
                            <span className="ticket-good-price">
                              <span>进 {product.cost}</span> <span>建议 {product.suggestedPrice}</span>
                            </span>
                          </span>
                        </span>
                      ))}
                    </span>
                    <span className="ticket-chosen" aria-hidden="true">
                      {selected && <CheckIcon size={16} />}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className={`start-action${saved ? ' start-action--restart' : ''}`}>
            <div className="start-action-copy">
              <strong className="start-action-title">
                {selectedStore.shortName}
                <span className="action-slash" aria-hidden="true">
                  /
                </span>
                <span className="num">{jiao(initialCash)}</span>
                <span className="action-plus">＋ 0 库存</span>
              </strong>
              <span className="start-action-hint">
                {saved ? '下一步确认是否覆盖' : '开局后店铺、时长和难度固定'}
              </span>
            </div>
            <button
              type="button"
              className={`btn btn--hero-cta ${saved ? 'btn--outline' : 'btn--ink'}`}
              onClick={() => onStartNew(selectedStoreId, duration, difficulty)}
            >
              {startLabel}
              <ArrowRightIcon size={25} />
            </button>
          </div>
          {legacy}
        </section>

        <footer className="home-footnote">
          <span className="footnote-stamp" aria-hidden="true">
            手账
          </span>
          <p>慢慢来，先把今天算清楚。</p>
          <span className="footnote-rule" aria-hidden="true" />
          <span>本地自动存档 · 无需登录</span>
        </footer>
      </main>
    </div>
  );
}
