import { useId } from 'react';
import { EVENTS, MAX_PRICE, MIN_PRICE, STORES } from '../game/v2';
import { Modal } from './Modal';
import { EVENT_KIND_VISUALS, STORE_VISUALS } from './theme';
import { BookIcon, CheckIcon, ReceiptIcon, WarningIcon } from './icons';

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const titleId = useId();
  const descId = useId();
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      describedBy={descId}
      panelClassName="help-panel"
      closeLabel="合上经营手册"
    >
      <div className="help-dialog">
        <header className="help-header">
          <span className="help-ribbon">
            <BookIcon size={18} />
            摊主必读
          </span>
          <h2 id={titleId}>先读一遍，再开张。</h2>
          <p id={descId}>
            选一间校园小店，经营 7 天、14 天、30 天或无限期。难度影响本金、日租和客流波动。开张后，本局店铺、时长和难度固定。
          </p>
        </header>

        <div className="help-scroll">
          <section className="manual-section" aria-labelledby={`${titleId}-flow`}>
            <h3 id={`${titleId}-flow`}>
              <span className="manual-no">1</span>
              每天就做这四件事
            </h3>
            <ol className="manual-flow">
              <li>
                <strong>看今日事件。</strong>
                每天开门前，事件和它对当前小店的确切倍率已经贴在柜台上了。
              </li>
              <li>
                <strong>进货、定价。</strong>
                逐件确认进货，立刻扣款。各商品可以分别改售价，在仓库里查看临期货和设置清仓。
              </li>
              <li>
                <strong>点“开始营业”。</strong>
                开门后不能再改价、进货。库存卖完就停，空仓开门也要计租，自救期除外。
              </li>
              <li>
                <strong>收下小票，翻到下一日。</strong>
                看看今天卖了多少、赚了还是亏了，再带着剩下的钱和库存继续。
              </li>
            </ol>
          </section>

          <section className="manual-section" aria-labelledby={`${titleId}-rules`}>
            <h3 id={`${titleId}-rules`}>
              <span className="manual-no">2</span>
              今天卖多少，怎么估？
            </h3>
            <p>
              标价是 {MIN_PRICE}～{MAX_PRICE} 元的整数，次日沿用。建议价是平日参考，今天的市场参考价随校情变化。标价超过顾客能接受的上限，需求会归零。
            </p>
            <div className="formula-card">
              <p><span className="formula-label">期望需求</span><code>基础需求 × 全店倍率 × 单品倍率 × 价格因子</code></p>
              <p><span className="formula-label">实际需求</span><code>期望需求 × 当天客流波动，再按小数部分的概率进位</code></p>
            </div>
            <ul className="manual-list">
              <li>价格因子在市场参考价时为 1，各商品对价格的敏感程度不同。降价最多把需求放大到 3 倍，低于进价时每卖一件都会亏钱。</li>
              <li>例如算出 2.3 件需求，有 30% 的机会进到 3 件，其余为 2 件。刷新不会重新抽取客流和进位结果。</li>
              <li>预测区间不受库存限制，也不保证成交。小票用同样的标价和运气，对比有无校情的需求。</li>
            </ul>
          </section>

          <section className="manual-section" aria-labelledby={`${titleId}-events`}>
            <h3 id={`${titleId}-events`}>
              <span className="manual-no">3</span>
              十二种校情，每周不重样
            </h3>
            <p>
              每 7 天重新抽取一轮，跨周不会连续两天遇到同一件事。校情当天生效，除了全店倍率，还会改变单品需求和顾客愿意出的价钱。
            </p>
            <div className="manual-table-wrap" role="region" aria-label="十二种校情对五家店的需求倍率表">
              <table className="manual-events-table">
                <caption>校情对各店的基础需求倍率</caption>
                <thead>
                  <tr>
                    <th scope="col">校园事件</th>
                    {STORES.map((store) => (
                      <th scope="col" key={store.id}>
                        <span style={{ color: STORE_VISUALS[store.id].accentSoft }}>{store.name}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {EVENTS.map((event) => {
                    const kind = EVENT_KIND_VISUALS[event.kind];
                    return (
                      <tr key={event.id}>
                        <th scope="row">
                          <span className="table-event">
                            <span className="kind-dot" style={{ background: kind.bright }} aria-hidden="true" />
                            {event.name}
                            <span className="table-kind" style={{ background: kind.soft, color: kind.ink }}>
                              {kind.label}
                            </span>
                          </span>
                        </th>
                        {STORES.map((store) => (
                          <td key={store.id}>×{event.impacts[store.id].toFixed(2)}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="manual-footnote">倍率大于 1 会抬高全店基础需求，小于 1 会压低。还要看单品变化，例如考试周教辅书走俏，漫画却可能滞销。</p>
          </section>

          <section className="manual-section" aria-labelledby={`${titleId}-money`}>
            <h3 id={`${titleId}-money`}>
              <span className="manual-no">4</span>
              仓库里，哪批货要先卖？
            </h3>
            <ul className="manual-checklist">
              <li><CheckIcon size={19} /><span><strong>整笔进货。</strong>从零库存开始。每次进货须填正整数，确认后不能退货。现金或仓位不够时整笔拒绝。卖出和报损都会腾出仓位。</span></li>
              <li><CheckIcon size={19} /><span><strong>先到期先卖。</strong>进货当天算第 1 天。第 4 天进的两天保质期面包能卖到第 5 天打烊。到期日相同先卖早到的，过期余货按进价报损。</span></li>
              <li><CheckIcon size={19} /><span><strong>仓库七折清仓。</strong>今天或明天到期的货可打折，自救时所有现货都可打折。5 元标价折后是 3.5 元，改价后跟着变。开业前可撤销，折扣不叠加，次日自动结束。</span></li>
              <li><CheckIcon size={19} /><span><strong>同一批顾客。</strong>先卖清仓货，正价需求要减去清仓销量。例如正价有 6 人愿买，若已售出 2 件折扣货，最多再卖 4 件正价货。</span></li>
            </ul>
          </section>
          <section className="manual-section">
            <h3><span className="manual-no">5</span>租金不够付，怎么自救？</h3>
            <p>打烊后先用现金和销售款付租，差额记为欠租。有欠款才会自救，从次日起最多三天免租。每天打烊先还欠租，再还赊购本金，余款归你。还清后次日恢复计租。</p>
            <p>每局可在自救时用一次紧急进货额度，上限为开局本金的一半。第一笔赊购成功后，当天可以分笔使用，打烊时剩余额度作废。赊购只能买货，会增加欠款，不延长自救期。</p>
            <p>自救第 3 天打烊仍未还清就破产。限时局到期不顺延，若同日破产则按破产结算。无限局可以在开业前主动结束，已确认的采购和债务保留，当天不再计租。</p>
          </section>
          <section className="manual-section manual-section--last">
            <h3><span className="manual-no">6</span>收好小票，核对总账</h3>
            <ul className="manual-checklist">
              <li><ReceiptIcon size={19}/><span><strong>当日净利润</strong> = 销售收入 − 已售成本 − 报损成本 − 应计租金。其余存货仍按进价估值。</span></li>
              <li><ReceiptIcon size={19}/><span><strong>打烊现金</strong> = 开账现金 − 现金进货款 + 销售额 − 实付租金 − 还款。欠租已计入费用，还款不再冲减利润。</span></li>
              <li><ReceiptIcon size={19}/><span><strong>累计净利润</strong> = 现金 + 库存进价总值 − 欠款 − 开局本金。成就印章只留作纪念。</span></li>
              <li><WarningIcon size={19}/><span><strong>进度存在当前浏览器。</strong>刷新后待收小票还在，重新开局确认后覆盖新版存档。旧版手账只供查阅。无限经营没有预设天数，保存仍受本机可用空间限制。</span></li>
            </ul>
          </section>
        </div>

        <footer className="help-footer">
          <span className="help-footer-note">读完了？铃铛一响，就该开张了。</span>
          <button type="button" className="btn btn--ink" onClick={onClose} data-autofocus="true">
            收好手册
          </button>
        </footer>
      </div>
    </Modal>
  );
}
