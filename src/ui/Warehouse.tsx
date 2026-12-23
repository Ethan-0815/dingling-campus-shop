import { useLayoutEffect, useRef } from 'react';
import {
  getStore,
  getUsedCapacity,
  getClearancePrice,
  getClearanceQuantity,
  getInventoryValue,
  type GameState,
  type ProductId,
  type StockBatch,
} from '../game/v2';
import { ProductGlyph, ArrowLeftIcon } from './icons';
import { jiao, yuan } from './format';

export function nearExpiry(batch: StockBatch, day: number) {
  return batch.expiresDay !== null && batch.expiresDay <= day + 1;
}

export function Warehouse({
  state,
  onReturn,
  toggle,
  jump = false,
}: {
  state: GameState;
  onReturn: () => void;
  toggle: (id: ProductId) => void;
  jump?: boolean;
}) {
  const store = getStore(state.storeId);
  const hasPerishables = store.products.some((product) => product.shelfLife !== null);
  const used = getUsedCapacity(state);
  const page = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const target = jump && page.current?.querySelector<HTMLElement>('.urgent-lot');
    if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'center' });
    } else {
      window.scrollTo(0, 0);
      page.current?.focus({ preventScroll: true });
    }
  }, [jump]);
  return (
    <main
      className="stock-book"
      tabIndex={-1}
      ref={page}
      aria-label="仓库"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onReturn();
      }}
    >
      <header>
        <button className="btn btn--ink" onClick={onReturn}>
          <ArrowLeftIcon size={19} />
          返回经营台
        </button>
        <h1>{store.name}仓库</h1>
        <b className="ink-seal">
          盘点
          <br />第 {state.day} 天
        </b>
      </header>
      <div className="stock-count">
        <span>
          库存总成本 <strong>{jiao(getInventoryValue(state))}</strong>
        </span>
        <span>
          已用{' '}
          <strong>
            {used} / {store.capacity}
          </strong>{' '}
          格
        </span>
        <span>
          剩余 <strong>{store.capacity - used}</strong> 格
        </span>
      </div>
      <p>
        {state.rescueDay
          ? '自救期间，所有库存都可按今天的最终标价打七折清仓。'
          : hasPerishables
            ? '今天或明天到期的商品可按今天的最终标价打七折清仓。'
            : '本店商品不会过期，自救期间可打七折清仓。'}
        {hasPerishables && '先卖最早到期的货。今天到期的货如果没卖完，打烊时按进价计入损失。'}
      </p>
      <div className="stock-pages">
        {store.products.map((p) => {
          const qty = state.inventory[p.id];
          const marked = state.clearance[p.id];
          const eligible = getClearanceQuantity(state, p.id);
          return (
            <article key={p.id}>
              <div className="stock-title">
                <ProductGlyph productId={p.id} size={56} />
                <div>
                  <h2>{p.name}</h2>每件占 {p.space} 格 · 共 {qty * p.space} 格
                </div>
                <strong>{qty} 件</strong>
              </div>
              <p>
                今天最多可卖 {qty} 件 · 库存成本 {yuan(qty * p.cost)}
              </p>
              {!qty && <p className="empty-lot">暂无库存</p>}
              {state.batches
                .filter((b) => b.productId === p.id)
                .map((b) => {
                  const near = nearExpiry(b, state.day);
                  return (
                    <p key={b.id} tabIndex={near ? -1 : undefined} className={near ? 'urgent-lot' : ''}>
                      第 {b.arrivedDay} 天进货 · 还剩 {b.quantity} 件 ·{' '}
                      <span className="lot-expiry">
                        {b.expiresDay === null ? '不会过期' : '第 ' + b.expiresDay + ' 天到期'}
                        {near && <b>{b.expiresDay === state.day ? '（今天）' : '（明天）'}</b>}
                      </span>
                    </p>
                  );
                })}
              {eligible > 0 && (
                <button aria-pressed={marked} className="btn lot-sale" onClick={() => toggle(p.id)}>
                  {marked ? '取消清仓' : '七折清仓'} · {eligible} 件 × {yuan(getClearancePrice(state, p.id))}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </main>
  );
}
