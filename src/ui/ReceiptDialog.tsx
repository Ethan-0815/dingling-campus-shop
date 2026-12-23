import { useEffect, useId, useRef, useState } from 'react';
import {
  acknowledgeReceipt,
  getEvent,
  getStore,
  getSummary,
} from '../game/v2';
import type { AchievementId, DayRecord, GameState } from '../game/v2';
import { Modal } from './Modal';
import { BellIcon, EventGlyph, ProductGlyph, ReceiptIcon } from './icons';
import { EVENT_KIND_VISUALS } from './theme';
import { decimal, jiao, kindLabel, multiplier, percentInteger, profitWord, signedJiao, yuan } from './format';
import './receipt2.css';
import { DailyResult } from './DailyResult';

const achievementNames: Record<AchievementId, string> = {
  comeback: '起死回生',
  'no-spoilage': '零损耗',
  'precise-order': '精准备货',
  'opening-day': '开门红',
  'record-profit': '生意兴隆',
};

function dailyNote(record: DayRecord) {
  if (record.profit > 0) {
    const best = record.lines.reduce((a, b) => a.grossProfit >= b.grossProfit ? a : b);
    return `最佳商品 · ${best.name}，毛利 ${signedJiao(best.grossProfit)}`;
  }
  if (record.profit === 0) return '今天收支持平';
  const losses = record.lines.map(line => ({ name: line.name + ' 低于进价售出', value: -line.grossProfit }));
  const main = [
    { name: '租金', value: record.rentDue },
    { name: '报损', value: record.spoilageCost },
    ...losses,
  ].reduce((a, b) => a.value >= b.value ? a : b);
  return `主要扣减 · ${main.name} ${jiao(main.value)}`;
}

function explainProfit(record: DayRecord) {
  const { lines, profit, rentDue, spoilageCost } = record;
  const gross = record.totalRevenue - record.totalCogs;
  if (profit === 0) return gross === 0 ? '今天没有净进账，也没有亏钱。' : '卖货的毛利刚好抵了当天的开支。';
  if (profit > 0) {
    const best = lines.reduce((a, b) => a.grossProfit >= b.grossProfit ? a : b);
    // 同价、同库存、同一次随机抽样。清仓有两档售价，不做单价推算。
    const extra = best.sold - Math.min(best.stockBeforeSale, best.noEventDemand);
    if (best.clearancePrice === null && extra > 0)
      return `${getEvent(record.eventId).name}让${best.name}多卖了 ${extra} 件，多赚了 ${yuan(extra * best.unitMargin)}。`;
    return `今天靠${best.name}赚得最多，卖了 ${best.sold} 件，贡献了 ${jiao(best.grossProfit)} 毛利。`;
  }
  if (spoilageCost > 0 && (spoilageCost >= rentDue || profit + spoilageCost >= 0))
    return `有 ${lines.reduce((n, l) => n + l.spoiled, 0)} 件货过期，损失了 ${jiao(spoilageCost)}。`;
  const worst = lines.reduce((a, b) => a.grossProfit <= b.grossProfit ? a : b);
  if (worst.grossProfit < 0 && gross <= 0)
    return `${worst.name}卖得比进价低，光这一项就亏了 ${jiao(-worst.grossProfit)}。`;
  const stocked = lines.filter(l => l.stockBeforeSale > 0);
  if (!stocked.length) return `今天没备货，没收入也要付租金 ${jiao(rentDue)}。`;
  const high = stocked.find(l => l.clearancePrice === null && l.priceFactor === 0);
  if (high && gross <= 0) return `${high.name}售价 ${yuan(high.price)} 太高，一件也没卖出。`;
  const short = stocked.filter(l => l.stockout && l.unitMargin > 0)
    .sort((a, b) => (b.demand - b.sold) * b.unitMargin - (a.demand - a.sold) * a.unitMargin)[0];
  if (short && gross < rentDue)
    return `${short.name}缺货，少卖了 ${short.demand - short.sold} 件，今天的毛利没能盖过租金。`;
  if (gross < rentDue) return `今天的毛利 ${jiao(gross)} 不够付租金 ${jiao(rentDue)}。`;
  return `毛利 ${jiao(gross)} 没能抵过租金和报损合计的 ${jiao(rentDue + spoilageCost)}。`;
}

function deltaText(delta: number): string {
  if (delta > 0) return `多 ${delta} 件`;
  if (delta < 0) return `少 ${Math.abs(delta)} 件`;
  return '不变';
}

export function ReceiptDialog({
  state,
  onSkipResult,
  onStateChange,
  storageWarning,
  restored = false,
}: {
  state: GameState;
  onSkipResult?: () => void;
  restored?: boolean;
  onStateChange: (next: GameState) => void;
  storageWarning: React.ReactNode;
}) {
  const titleId = useId();
  const descId = useId();
  const [acking, setAcking] = useState(false);
  const [ackError, setAckError] = useState('');
  const ackRef = useRef(false);
  const open = state.pendingReceipt !== null;
  const record = state.pendingReceipt;
  const scrollRef = useRef<HTMLDivElement>(null);
  const preview = !!(record && onSkipResult);
  useEffect(() => {
    if (open && !preview) scrollRef.current?.focus({ preventScroll: true });
  }, [open, preview]);

  useEffect(() => {
    if (!open) {
      ackRef.current = false;
      setAcking(false);
      setAckError('');
    }
  }, [open]);

  let content = null;
  if (record && onSkipResult) {
    content = <DailyResult record={record} titleId={titleId} onSkip={onSkipResult} />;
  } else if (record) {
    const store = getStore(state.storeId);
    const event = getEvent(record.eventId);
    const kind = EVENT_KIND_VISUALS[event.kind];
    const isFinal = state.status !== 'playing';
    const summary = isFinal ? getSummary(state) : null;
    const profitTone = record.profit > 0 ? 'is-profit' : record.profit < 0 ? 'is-loss' : 'is-even';

    // 结算层已按自救、连续无损、精准备货、首日盈利和破纪录排序。
    const achievement = record.achievements[0];
    const seal = achievement ? achievementNames[achievement] : isFinal ? '本季打烊' : '今日已打烊';
    const remaining = Math.min(state.rescueDaysRemaining, (state.duration ?? Infinity) - record.day);
    const ending = state.endReason === 'bankruptcy' ? '自救期满，破产结算' : '营业到期，查看总账';

    const handleAck = () => {
      if (ackRef.current || !record) return;
      ackRef.current = true;
      setAcking(true);
      setAckError('');
      try {
        const next = acknowledgeReceipt(state);
        onStateChange(next);
      } catch {
        ackRef.current = false;
        setAcking(false);
        setAckError('小票暂时没能收下，请再点一次。账本没有丢。');
      }
    };

    content = (
      <div className={`receipt-dialog${isFinal ? ' receipt-dialog--final' : ''}`} data-day={record.day} data-restored={restored}>
        {storageWarning}
        <div
          className="receipt-scroll"
          ref={scrollRef}
          tabIndex={0}
          data-autofocus="true"
          role="region"
          aria-label={`第 ${record.day} 天经营小票明细，可上下滚动`}
        >
          <header className="receipt-header">
            <div className="receipt-topline">
              <span className="receipt-brandline">
                <BellIcon size={17} />
                叮铃小店 · 每日经营小票
              </span>
              <span className="receipt-serial">No. {String(record.day).padStart(2, '0')}</span>
            </div>
            <h2 id={titleId} className="receipt-title">
              第 {record.day} 天，营业结束。
            </h2>
            <p id={descId} className="receipt-subtitle">
              {store.name} · {event.name} · {state.duration ? `共 ${state.duration} 天里的第 ${record.day} 天` : `无限经营 · 第 ${Math.ceil(record.day / 7)} 周`}
            </p>

            <div className="receipt-event-card">
              <EventGlyph eventId={event.id} kind={event.kind} size={58} />
              <div className="receipt-event-copy">
                <p className="receipt-event-kicker">
                  今日校情
                  <span className="kind-chip" style={{ background: kind.soft, color: kind.ink }}>
                    {kindLabel(event.kind)}
                  </span>
                </p>
                <strong className="receipt-event-name">{event.name}</strong>
                <p>{event.description}</p>
              </div>
              <div className="receipt-event-mult">
                <span>本店需求</span>
                <strong>{multiplier(record.eventMultiplier)}</strong>
                <small>今日生效</small>
              </div>
            </div>
            <span className={`receipt-stamp${isFinal ? ' receipt-stamp--final' : ''}`} data-achievement={achievement} aria-hidden="true">
              <span className="receipt-stamp-main">
                <span>{seal.slice(0, 2)}</span>
                <span>{seal.slice(2)}</span>
              </span>
              <small>叮铃小店</small>
            </span>
            <div className="receipt-totals">
              <div className={profitTone}>当日净利润 <strong>{signedJiao(record.profit)}</strong></div>
              <div>打烊现金 <strong>{jiao(record.closingCash)}</strong></div>
              {record.debt > 0 && (
                <div className="is-loss">
                  未还欠款 <strong>{jiao(record.debt)}</strong>
                  <span>{isFinal ? ending : `自救剩余 ${remaining} 天 · 第 ${record.day + remaining} 天打烊截止`}</span>
                </div>
              )}
              <p>
                {dailyNote(record)}
                {record.achievements.length > 0 && <b>今日成就 · {record.achievements.map(id => achievementNames[id]).join('、')}</b>}
                {record.rescueDay && !record.debt && <b>欠款已还清</b>}
              </p>
              <p className="receipt-reason">{explainProfit(record)}</p>
            </div>
          </header>

          <section className="receipt-section" aria-labelledby={`${titleId}-sales`}>
            <div className="receipt-section-head">
              <h3 id={`${titleId}-sales`}>一、今日卖了多少</h3>
              <span>逐品小计</span>
            </div>
            <div className="receipt-table-wrap">
              <table className="receipt-sales-table">
                <thead>
                  <tr>
                    <th scope="col">商品</th>
                    <th scope="col">销量</th>
                    <th scope="col">售价</th>
                    <th scope="col">销售额</th>
                    <th scope="col">已售成本</th>
                  </tr>
                </thead>
                <tbody>
                  {record.lines.map((line) => (
                    <tr key={line.productId}>
                      <th scope="row">
                        <span className="receipt-product">
                          <ProductGlyph productId={line.productId} size={29} />
                          {line.name}
                        </span>
                      </th>
                      <td>
                        {line.sold} 件
                        {line.clearancePrice !== null && <small>清仓 {line.clearanceSold} 件</small>}
                      </td>
                      <td>
                        {yuan(line.price)}
                        {line.clearancePrice !== null && <small>{yuan(line.clearancePrice)}</small>}
                      </td>
                      <td>{jiao(line.revenue)}</td>
                      <td>{jiao(line.cogs)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={3}>
                      今日合计
                    </th>
                    <td>{jiao(record.totalRevenue)}</td>
                    <td>{jiao(record.totalCogs)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="receipt-profit-row">
              <div className="receipt-profit-formula">
                <span>销售额 {jiao(record.totalRevenue)}</span>
                <span aria-hidden="true">−</span>
                <span>已售成本 {jiao(record.totalCogs)}</span>
                <span>− 报损 {jiao(record.spoilageCost)}</span>
                <span>− 应计租金 {jiao(record.rentDue)}</span>
                <span aria-hidden="true">=</span>
              </div>
              <div className={`receipt-profit ${profitTone}`}>
                <span>当日盈亏</span>
                <strong>{signedJiao(record.profit)}</strong>
                <em>{profitWord(record.profit)}</em>
              </div>
            </div>
          </section>

          <section className="receipt-section receipt-cashbridge" aria-labelledby={`${titleId}-cash`}>
            <div className="receipt-section-head">
              <h3 id={`${titleId}-cash`}>二、柜台现金桥</h3>
              <span>每一元都有来路</span>
            </div>
            <div className="cashbridge-flow">
              {([
                ['开门现金', record.openingCash],
                ['− 今日进货', record.purchaseSpend],
                ['＋ 今日销售收入', record.totalRevenue],
                ['− 实付租金', record.rentPaid],
                ['− 还款', record.debtPayment],
                ['＝ 柜存现金', record.closingCash],
              ] as const).map(([name, value], index, items) => (
                <div key={name} className={`cashbridge-node${index === items.length - 1 ? ' cashbridge-node--result' : ''}`}>
                  <span>{name}</span>
                  <strong>{jiao(value)}</strong>
                </div>
              ))}
            </div>
            <p className="cashbridge-note">
              {jiao(record.openingCash)} − {jiao(record.purchaseSpend)} ＋ {jiao(record.totalRevenue)} − {jiao(record.rentPaid)} − {jiao(record.debtPayment)} ＝ {jiao(record.closingCash)}。
              {record.rescueDay ? `自救第 ${record.rescueDay} 天免租。` : '进货只列现金付款。'}
            </p>
            <p className="cashbridge-note">
              还欠租 {jiao(record.rentRepaid)} · 还赊购本金 {jiao(record.creditRepaid)}。还款不重复扣利润。
            </p>
            <p className="cashbridge-note">
              开门欠款 {jiao(record.openingDebt)} ＋ 新欠租 {jiao(record.newRentDebt)} ＋ 赊购进货 {jiao(record.creditSpend)} − 还款 {jiao(record.debtPayment)} ＝ 打烊欠款 {jiao(record.debt)}。
            </p>
          </section>

          <section className="receipt-section" aria-labelledby={`${titleId}-effect`}>
            <div className="receipt-section-head">
              <h3 id={`${titleId}-effect`}>三、今日事件，实际改变了多少</h3>
              <span>只看事件前后</span>
            </div>
            <p className="receipt-section-intro">
              按同一标价和随机因子对比。校情影响客流和参考价，本店倍率 {multiplier(record.eventMultiplier)}。需求未受库存限制。
            </p>
            <div className="effect-lines">
              {record.lines.map((line) => {
                const delta = line.demand - line.noEventDemand;
                const soldOutExactly = line.sold > 0 && line.sold === line.demand && line.sold === line.stockBeforeSale;
                return (
                  <div className="effect-line" key={line.productId}>
                    <div className="effect-line-main">
                      <span className="effect-name">{line.name}</span>
                      <span className="effect-before">
                        无事件需求 <strong>{line.noEventDemand}</strong>
                      </span>
                      <span className="effect-arrow" aria-hidden="true">→</span>
                      <span className="effect-after">
                        事件后 <strong>{line.demand}</strong> 件
                      </span>
                      <span className={`effect-delta${delta > 0 ? ' is-up' : delta < 0 ? ' is-down' : ''}`}>
                        {deltaText(delta)}
                      </span>
                    </div>
                    <div className="effect-line-meta">
                      <span>随机因子 {percentInteger(line.noisePercent)}</span>
                      <span>价格因子 ×{decimal(line.priceFactor, 3)}</span>
                      <span>市场参考价 {yuan(line.marketPrice)}</span>
                      {line.clearancePrice !== null && <span>清仓价需求 {line.clearanceDemand} 件，与正价共享客流</span>}
                      {line.stockout && (
                        <span className="effect-stockout">
                          {line.stockBeforeSale === 0 ? '未备货 · 无货可卖' : '售罄 · 有需求没接住'}：可售 {line.stockBeforeSale} 件，少卖 {line.demand - line.sold} 件
                        </span>
                      )}
                      {soldOutExactly && (
                        <span className="effect-soldout-exact">刚好售罄：可售和需求都是 {line.stockBeforeSale} 件，没有少卖</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="receipt-section" aria-labelledby={`${titleId}-stock`}>
            <div className="receipt-section-head">
              <h3 id={`${titleId}-stock`}>四、库存去了哪里</h3>
              <span>{isFinal ? '期末盘点' : '剩下的，明天接着卖'}</span>
            </div>
            <div className="receipt-stock-lines">
              {record.lines.map((line) => (
                <div className="receipt-stock-line" key={line.productId}>
                  <span className="stock-line-name">{line.name}</span>
                  <span className="stock-equation">
                    <span>上日余 <strong>{line.openingStock}</strong></span>
                    <span aria-hidden="true">＋</span>
                    <span>今日进 <strong>{line.purchasedQty}</strong>{line.creditPurchasedQty > 0 && `（含赊购 ${line.creditPurchasedQty}）`}</span>
                    <span aria-hidden="true">−</span>
                    <span>售出 <strong>{line.sold}</strong></span>
                    <span aria-hidden="true">−</span>
                    <span>报损 <strong>{line.spoiled}</strong>{line.spoiled > 0 && `（${yuan(line.spoiled * line.cost)}）`}</span>
                    <span aria-hidden="true">＝</span>
                    <strong className="stock-leftover">{line.leftover} 件</strong>
                  </span>
                </div>
              ))}
            </div>
            <p className="receipt-section-intro receipt-stock-foot">
              {isFinal
                ? `期末实物库存按进价计值 ${jiao(record.inventoryValue)}，已计入总资产。`
                : `${jiao(record.inventoryValue)} 的库存按进价带入下一日，不记为今天的费用。`}
            </p>
          </section>

          {isFinal && summary && (
            <section className="receipt-final-peek" aria-labelledby={`${titleId}-final`}>
              <div className="receipt-final-head">
                <ReceiptIcon size={24} />
                <div>
                  <span>{summary.daysOperated} 天总账 · 先看一眼</span>
                  <h3 id={`${titleId}-final`}>{ending}</h3>
                </div>
              </div>
              <dl className="receipt-final-grid">
                <div>
                  <dt>累计销售额</dt>
                  <dd>{jiao(summary.totalRevenue)}</dd>
                </div>
                <div>
                  <dt>累计已售成本</dt>
                  <dd>{jiao(summary.totalCogs)}</dd>
                </div>
                <div className="is-highlight">
                  <dt>{summary.daysOperated} 日累计利润</dt>
                  <dd>{signedJiao(summary.totalProfit)}</dd>
                </div>
                <div>
                  <dt>期末现金</dt>
                  <dd>{jiao(summary.endingCash)}</dd>
                </div>
                <div>
                  <dt>期末库存估值</dt>
                  <dd>{jiao(summary.endingInventoryValue)}</dd>
                </div>
                <div>
                  <dt>期末总资产</dt>
                  <dd>{jiao(summary.endingAssets)}</dd>
                </div>
                <div><dt>累计租金</dt><dd>{jiao(summary.totalRent)}</dd></div>
                <div><dt>累计报损</dt><dd>{jiao(summary.totalSpoilage)}</dd></div>
                <div><dt>未偿欠款</dt><dd>{jiao(summary.debt)}</dd></div>
                <div><dt>期末净资产</dt><dd>{jiao(summary.netAssets)}</dd></div>
              </dl>
              <p>收下这张最终小票，柜台就会翻到完整总账。</p>
            </section>
          )}
          <p className="receipt-barcode" aria-hidden="true">
            <span>叮铃小店</span>
            <i />
            <small>第 {record.day} 天 · 校园经营手账</small>
          </p>
        </div>

        <footer className="receipt-footer">
          {ackError && (
            <p className="receipt-ack-error" role="alert">
              {ackError}
            </p>
          )}
          <div className="receipt-footer-note">
            {isFinal ? ending : `收下后，柜台翻到第 ${record.day + 1} 天。`}
            <span>按 Esc 也可以收下小票</span>
          </div>
          <button
            type="button"
            className="btn btn--ink receipt-ack"
            onClick={handleAck}
            disabled={acking}
            aria-busy={acking}
          >
            <ReceiptIcon size={22} />
            {acking ? '正在收好…' : isFinal ? '收下最终小票，看总账' : '收下小票，迎接明天'}
          </button>
        </footer>
      </div>
    );
  }

  return (
    <Modal
      open={open && Boolean(record)}
      onClose={onSkipResult ?? (
        open && record
          ? () => {
              // 与底部主按钮同一路径：Esc 视同收下小票；忙碌时由 ackRef 防重。
              const button = document.querySelector<HTMLButtonElement>('.receipt-ack');
              if (!acking) button?.click();
            }
          : undefined
      )}
      labelledBy={titleId}
      describedBy={preview ? undefined : descId}
      layerClassName={preview ? 'result-layer' : undefined}
      panelClassName={preview ? 'result-panel' : 'receipt-panel'}
      closeOnBackdrop={false}
      showCloseButton={false}
    >
      {content}
    </Modal>
  );
}
