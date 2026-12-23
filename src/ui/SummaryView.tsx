import { useEffect, useState, type CSSProperties } from 'react';
import * as legacy from '../game';
import { getEvent, getStore, getSummary, type DayRecord, type GameState } from '../game/v2';
import { ArrowLeftIcon, ArrowRightIcon, BellIcon, BookIcon, CheckIcon, EventGlyph, HomeIcon, RestartIcon, StoreMark, WarningIcon } from './icons';
import { EVENT_KIND_VISUALS, STORE_VISUALS } from './theme';
import { jiao, signedJiao, kindLabel, multiplier, profitWord, signedYuan, yuan } from './format';
import './receipt2.css';

function toneOf(value: number) {
  return value > 0 ? 'is-profit' : value < 0 ? 'is-loss' : 'is-even';
}

export function SummaryView({
  state,
  restored = false,
  readWeek,
  onNewSame,
  onGoHome,
  onOpenHelp,
}: {
  state: GameState | legacy.GameState;
  readWeek?: (week: number) => Promise<DayRecord[]>;
  restored?: boolean;
  onNewSame: () => void;
  onGoHome: () => void;
  onOpenHelp: () => void;
}) {
  const store = state.version === 1 ? legacy.getStore(state.storeId) : getStore(state.storeId);
  const visual = STORE_VISUALS[store.id];
  const modern = state.version === 2;
  const summary = modern ? getSummary(state) : { ...legacy.getSummary(state), debt: 0 };
  const money = modern ? jiao : yuan;
  const signed = modern ? signedJiao : signedYuan;
  const days = modern ? state.totals.daysOperated : state.records.length;
  const ending = modern && state.endReason === 'bankruptcy' ? '自救期满，破产结算'
    : modern && state.endReason === 'voluntary' ? '主动结束经营' : '营业到期';
  const debt = summary.debt;
  const netAssets = summary.endingAssets - debt;
  const assetWord = modern ? '净资产' : '总资产';
  const assetChange = netAssets - summary.initialCash;
  const salesProfit = summary.totalRevenue - summary.totalCogs
    - (modern ? state.totals.totalRent + state.totals.totalSpoilage : 0);
  const checkBalanced = assetChange === summary.totalProfit && salesProfit === summary.totalProfit;
  const profitTone = toneOf(summary.totalProfit);
  const weeks = Math.ceil(days / 7);
  const [week, setWeek] = useState(weeks);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState<DayRecord[] | 'loading' | 'failed'>('loading');
  const firstDay = Math.max(1, (week - 1) * 7 + 1);
  const count = Math.min(7, days - firstDay + 1);

  useEffect(() => {
    if (!modern || !week || !readWeek) return;
    let current = true;
    setPage('loading');
    readWeek(week).then(records => {
      if (!current) return;
      const valid = records.length === count && records.every((r, i) => r.day === firstDay + i);
      setPage(valid ? records : 'failed');
    }).catch(() => {
      if (current) setPage('failed');
    });
    return () => { current = false; };
  }, [modern, week, readWeek, firstDay, count, retry]);

  const records = modern ? Array.isArray(page) ? page : [] : state.records;
  const subtotal = records.reduce((total, record) => total + record.profit, 0);

  return (
    <div
      className="summary-screen"
      data-store={store.id}
      data-restored={restored || !modern}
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
      <header className="game-header summary-header">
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
          <nav className="game-nav" aria-label="总结页操作">
            <button type="button" className="btn btn--topbar" onClick={onGoHome}>
              <HomeIcon size={18} />
              回首页
            </button>
            <button type="button" className="btn btn--topbar" onClick={onOpenHelp}>
              <BookIcon size={19} />
              经营手册
            </button>
          </nav>
        </div>
      </header>

      <main className="summary-main">
        <section className="summary-hero" aria-labelledby="summary-title">
          <div className="summary-hero-copy">
            <p className="summary-kicker">
              <span className="summary-kicker-stamp" aria-hidden="true">
                打烊
              </span>
              实际营业 {days} 天 · 最终总账
            </p>
            <h1 id="summary-title">{ending}。</h1>
            <p className="summary-deck">
              {store.name}的铃铛今天歇一歇。
              {!checkBalanced
                ? '账目有出入，请核对销售、成本和结存。'
                : summary.totalProfit > 0
                ? '柜台上多了一笔看得见的进账。'
                : summary.totalProfit < 0
                  ? '亏掉的部分也一笔一笔写下了来由。'
                  : '收支持平，账本上一笔不差。'}
            </p>
            <div className="summary-shopline">
              <StoreMark storeId={store.id} size={60} />
              <div>
                <strong>{store.shortName}</strong>
                <span>{store.tagline}</span>
              </div>
              <div className="summary-days-stamp">
                {Array.from({ length: count }, (_, index) => (
                  <span key={index} title={`第 ${firstDay + index} 天已记账`}>
                    {firstDay + index}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="summary-seal-block" aria-hidden="true">
            <span className="summary-seal-stitch">叮铃小店</span>
            <strong>本局<br />打烊</strong>
            <span className="summary-seal-stitch">{checkBalanced ? '核对无误' : '待核对'}</span>
          </div>
        </section>

        <div className="summary-grid">
          <section className="final-ledger" aria-labelledby="summary-ledger-title">
            <header className="final-ledger-head">
              <div>
                <p className="ledger-kicker">总账 · {store.name}</p>
                <h2 id="summary-ledger-title">{days} 个营业日，一本明白账。</h2>
              </div>
              <span className="final-ledger-mark" aria-hidden="true">丁</span>
            </header>

            <div className="final-accounts">
              <div className="account-row">
                <span>累计销售额</span>
                <strong>{money(summary.totalRevenue)}</strong>
              </div>
              <div className="account-row account-row--minus">
                <span>减：累计已售商品成本</span>
                <strong>{money(-summary.totalCogs)}</strong>
              </div>
              {modern && <>
                <div className="account-row account-row--minus">
                  <span>减：累计租金</span>
                  <strong>{money(-state.totals.totalRent)}</strong>
                </div>
                <div className="account-row account-row--minus">
                  <span>减：累计报损</span>
                  <strong>{money(-state.totals.totalSpoilage)}</strong>
                </div>
              </>}
              <div className={`account-row account-row--profit ${profitTone}`}>
                <span>
                  {days} 日累计利润
                  <small>{profitWord(summary.totalProfit)}</small>
                </span>
                <strong>{signed(summary.totalProfit)}</strong>
              </div>
            </div>

            <div className="final-balance-sheet" aria-label="期末资产构成">
              <div className="balance-row">
                <span>期末现金</span>
                <strong>{money(summary.endingCash)}</strong>
              </div>
              <div className="balance-row">
                <span>
                  期末库存估值
                  <small>剩余库存 × 进价</small>
                </span>
                <strong>{money(summary.endingInventoryValue)}</strong>
              </div>
              <div className={modern ? 'balance-row' : 'balance-row balance-row--total'}>
                <span>期末总资产</span>
                <strong>{money(summary.endingAssets)}</strong>
              </div>
              {modern && <>
                <div className="balance-row">
                  <span>未偿欠款</span>
                  <strong className={debt ? 'debt-due' : ''}>{money(debt)}</strong>
                </div>
                <div className="balance-row balance-row--total">
                  <span>期末净资产</span>
                  <strong>{money(netAssets)}</strong>
                </div>
              </>}
            </div>

            <div className={`final-check${checkBalanced ? ' is-balanced' : ''}`}>
              <span className="final-check-icon" aria-hidden="true">
                {checkBalanced ? <CheckIcon size={22} /> : <WarningIcon size={22} />}
              </span>
              <div>
                <span className="final-check-label">账实核对</span>
                <p>
                  期末{assetWord} <strong>{money(netAssets)}</strong>
                  <span aria-hidden="true"> − </span>
                  起始资金 <strong>{money(summary.initialCash)}</strong>
                  <span aria-hidden="true"> = </span>
                  <strong className="final-check-result">{signed(assetChange)}</strong>
                  {checkBalanced && <span className="sr-only">，与{days}日累计利润相等。</span>}
                </p>
                {checkBalanced ? (
                  <small>{assetWord} − 起始资金 = {days} 日累计利润，两边对得上。</small>
                ) : (
                  <p role="alert">
                    账实不符。与{days}日累计利润相比，资产变动差额 {signed(assetChange - summary.totalProfit)}，
                    销售额减成本费用后的差额 {signed(salesProfit - summary.totalProfit)}。
                  </p>
                )}
              </div>
            </div>
          </section>

          <div className="summary-side">
            <section className="summary-actions" aria-labelledby="summary-actions-title">
              <h2 id="summary-actions-title">铃铛明天还响吗？</h2>
              <p>
                再开一局会从第一天重新领 {money(summary.initialCash)} 的本金。新一局确认开店后会覆盖这局总结。
              </p>
              <button type="button" className="btn btn--ink summary-action-primary" onClick={onNewSame}>
                <RestartIcon size={22} />
                再开一局
                <span className="summary-action-sub">同店 · 新种子</span>
              </button>
              <button type="button" className="btn btn--outline summary-action-secondary" onClick={onGoHome}>
                <ArrowLeftIcon size={20} />
                换一家店
              </button>
              <p className="summary-actions-note">
                每次重开都会先弹确认；点“换一家店”本身不会清掉这局记录。
              </p>
            </section>

            <section className="week-ledger" aria-labelledby="week-ledger-title">
              <div className="week-ledger-head">
                <h2 id="week-ledger-title">逐日流水账</h2>
                {weeks > 1 ? (
                  <nav aria-label="按周翻阅流水" className="week-nav">
                    <button type="button" className="btn btn--text" disabled={week <= 1} onClick={() => setWeek(week - 1)}>上一周</button>
                    <span aria-live="polite">第 {week} / {weeks} 周</span>
                    <button type="button" className="btn btn--text" disabled={week >= weeks} onClick={() => setWeek(week + 1)}>下一周</button>
                  </nav>
                ) : <span>每日事件与盈亏</span>}
              </div>
              <table className="week-ledger-table">
                <thead>
                  <tr>
                    <th scope="col">日</th>
                    <th scope="col">今日校情</th>
                    <th scope="col">本店倍率</th>
                    <th scope="col">当日盈亏</th>
                  </tr>
                </thead>
                <tbody>
                  {!records.length && (
                    <tr><td className="week-empty" colSpan={4} role="status">
                      {!days ? '尚未营业，没有流水。' : !readWeek || page === 'failed' ? (
                        <>本周账目暂时无法核对。{readWeek && <button type="button" className="btn btn--text" onClick={() => setRetry(retry + 1)}>重试</button>}</>
                      ) : '正在翻开流水账…'}
                    </td></tr>
                  )}
                  {records.map((record) => {
                    const event = 'debt' in record ? getEvent(record.eventId) : legacy.getEvent(record.eventId);
                    const kind = EVENT_KIND_VISUALS[event.kind];
                    const tone = toneOf(record.profit);
                    return (
                      <tr key={record.day}>
                        <th scope="row">
                          <span className="week-day-no">第{record.day}天</span>
                        </th>
                        <td>
                          <span className="week-event">
                            <EventGlyph eventId={event.id} kind={event.kind} size={30} />
                            <span>
                              <strong>{event.name}</strong>
                              <small style={{ background: kind.soft, color: kind.ink }}>
                                {kindLabel(event.kind)}
                              </small>
                            </span>
                          </span>
                        </td>
                        <td className="week-mult">{multiplier(record.eventMultiplier)}</td>
                        <td className={`week-profit ${tone}`}>{signed(record.profit)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="week-ledger-foot">
                <span>{weeks > 1 ? '本周合计' : '全局合计'}</span>
                <strong className={toneOf(subtotal)}>{records.length || !days ? signed(subtotal) : '—'}</strong>
              </div>
            </section>
          </div>
        </div>

        <footer className="summary-foot">
          <span className="summary-foot-mark" aria-hidden="true">
            <ArrowRightIcon size={18} />
          </span>
          <p>{checkBalanced ? `${assetWord}减去起始资金，正好等于本局累计利润。` : '账目尚未核对通过，请查阅上方的差额。'}</p>
          <button type="button" className="btn btn--text summary-help-link" onClick={onOpenHelp}>
            <BookIcon size={18} />
            还有不懂的？翻翻经营手册
          </button>
        </footer>
      </main>
    </div>
  );
}
