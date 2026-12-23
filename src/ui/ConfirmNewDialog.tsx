import { useId } from 'react';
import { getRules, getStore } from '../game/v2';
import type { Difficulty, Duration, GameState, StoreId } from '../game/v2';
import { Modal } from './Modal';
import { StoreMark, WarningIcon } from './icons';
import { STORE_VISUALS } from './theme';
import { jiao } from './format';

export function ConfirmNewDialog({
  open,
  existing,
  storeId,
  duration = 7,
  difficulty = 'standard',
  onCancel,
  onConfirm,
}: {
  open: boolean;
  existing: GameState | null;
  storeId: StoreId;
  duration?: Duration;
  difficulty?: Difficulty;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const titleId = useId();
  const descId = useId();
  const nextStore = getStore(storeId);
  const { initialCash, rent } = getRules(storeId, difficulty);
  const level = { easy: '轻松', standard: '标准', hard: '困难' }[difficulty];
  const nextVisual = STORE_VISUALS[nextStore.id];
  const oldStore = existing ? getStore(existing.storeId) : null;
  const oldVisual = oldStore ? STORE_VISUALS[oldStore.id] : null;

  return (
    <Modal
      open={open}
      onClose={onCancel}
      labelledBy={titleId}
      describedBy={descId}
      panelClassName="confirm-panel"
      closeOnBackdrop
      closeLabel="先不重开"
    >
      <div className="confirm-dialog">
        <span className="confirm-stamp" aria-hidden="true">
          <WarningIcon size={28} />
        </span>
        <p className="confirm-kicker">要另起一本账吗？</p>
        <h2 id={titleId}>覆盖当前存档，重新开张？</h2>
        <p id={descId} className="confirm-copy">
          {existing && existing.status !== 'playing'
            ? '上局已打烊，总账还在。重新开局会把这本账换成一张白纸，之后不能找回。'
            : existing
              ? `你正在经营${oldStore?.name}，已经记到第 ${existing.day} 天。重新开局会清掉这段进度，之后不能找回。`
              : '重新开局会覆盖当前经营进度，之后不能找回。'}
        </p>

        <div className="confirm-compare" aria-label="新旧存档对比">
          {existing && oldStore && oldVisual && (
            <>
              <div className="compare-slip compare-slip--old">
                <span className="compare-tag">现在的存档</span>
                <StoreMark storeId={oldStore.id} size={44} />
                <div>
                  <strong>{oldStore.name}</strong>
                  <span>
                    {existing.status !== 'playing' ? `已打烊 · 共 ${existing.totals.daysOperated} 天` : `已记到第 ${existing.day} 天`}
                    {' · '}柜存 {jiao(existing.cash)}
                  </span>
                </div>
              </div>
              <span className="compare-arrow" aria-hidden="true">
                →
              </span>
            </>
          )}
          <div
            className="compare-slip compare-slip--new"
            style={
              {
                '--slip-accent': nextVisual.accent,
                '--slip-accent-strong': nextVisual.accentStrong,
                '--slip-soft': nextVisual.accentSoft,
              } as React.CSSProperties
            }
          >
            <span className="compare-tag">即将开张</span>
            <StoreMark storeId={nextStore.id} size={44} />
            <div>
              <strong>{nextStore.name}</strong>
              <span>
                {duration === null ? '无限经营' : `${duration} 天`} · {level} · 0 库存
              </span>
              <span>
                本金 {jiao(initialCash)} · 日租 {jiao(rent)}
              </span>
            </div>
          </div>
        </div>

        <div className="confirm-actions">
          <button type="button" className="btn btn--ghost" onClick={onCancel} data-autofocus="true">
            先不重开
          </button>
          <button type="button" className="btn btn--danger" onClick={onConfirm}>
            确认覆盖，领 {initialCash / 10} 元开店
          </button>
        </div>
        <p className="confirm-fineprint">只覆盖新版存档，旧版账本仍可查阅。</p>
      </div>
    </Modal>
  );
}
