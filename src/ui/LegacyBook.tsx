import { getStore, getEvent, getSummary, type GameState } from '../game';
import { yuan, signedYuan } from './format';

export function LegacyBook({ state, onHome }: { state: GameState; onHome: () => void }) {
  const store = getStore(state.storeId);
  const summary = getSummary(state);
  return (
    <main className="stock-book legacy-book">
      <header>
        <button className="btn btn--ink" onClick={onHome}>
          回首页
        </button>
        <h1>{store.name} · 旧版账本</h1>
        <b className="ink-seal">只读</b>
      </header>
      <div className="stock-count">
        <strong>
          {state.status === 'finished' ? '七日总账' : '截至当前'} · 第 {state.day} 天
        </strong>
        <span>现金 {yuan(state.cash)}</span>
        <span>累计销售额 {yuan(summary.totalRevenue)}</span>
        <span>已售成本 {yuan(summary.totalCogs)}</span>
        <span>累计利润 {signedYuan(summary.totalProfit)}</span>
        <span>总资产 {yuan(summary.endingAssets)}</span>
      </div>
      <p>现有库存　{store.products.map((p) => p.name + ' ' + state.inventory[p.id] + ' 件').join(' · ')}</p>
      {state.records
        .slice()
        .reverse()
        .map((r) => (
          <details key={r.day} open={state.pendingReceipt === r.day}>
            <summary>
              第 {r.day} 天 · {getEvent(r.eventId).name} · {signedYuan(r.profit)}{' '}
              {state.pendingReceipt === r.day ? '待收小票' : ''}
            </summary>
            <p>
              开门 {yuan(r.openingCash)} − 进货 {yuan(r.purchaseSpend)} ＋ 销售 {yuan(r.totalRevenue)} ＝ 打烊{' '}
              {yuan(r.closingCash)}
            </p>
            {r.lines.map((l) => (
              <p key={l.productId}>
                {l.name} · 售价 {yuan(l.price)} · 需求 {l.noEventDemand} → {l.demand} · 售出 {l.sold} 件 ·
                销售额 {yuan(l.revenue)} · 已售成本 {yuan(l.cogs)} · 结余 {l.leftover} 件
              </p>
            ))}
          </details>
        ))}
    </main>
  );
}
