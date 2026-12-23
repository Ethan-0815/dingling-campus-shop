import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createGame, type GameState, type StoreId, type Difficulty, type Duration } from './game/v2';
import { ConfirmNewDialog } from './ui/ConfirmNewDialog';
import { GameScreen } from './ui/GameScreen';
import { HelpDialog } from './ui/HelpDialog';
import { StartScreen } from './ui/StartScreen';
import { LegacyBook } from './ui/LegacyBook';
import { createUiSeed } from './ui/storage';
import { openSaveSlotV2, readLegacySave, type SaveActionV2, type SaveIssueV2 } from './ui/storageV2';

type Slot = Awaited<ReturnType<typeof openSaveSlotV2>>;
type Options = { storeId: StoreId; duration: Duration; difficulty: Difficulty };
type Change = SaveActionV2 | { type: 'start'; game: GameState };

export default function App() {
  const [slot, setSlot] = useState<Slot>();
  useEffect(() => {
    let active = true;
    void openSaveSlotV2().then((value) => {
      if (active) setSlot(value);
    });
    return () => {
      active = false;
    };
  }, []);
  return slot ? (
    <Shop slot={slot} />
  ) : (
    <p className="boot-note" role="status">
      正在翻开账本…
    </p>
  );
}

function Shop({ slot }: { slot: Slot }) {
  const [legacy] = useState(() => readLegacySave());
  const [game, setGame] = useState(slot.saved?.state ?? null);
  const [view, setView] = useState<'home' | 'game' | 'legacy'>(game ? 'game' : 'home');
  const [store, setStore] = useState<StoreId>(game?.storeId ?? 'drinks');
  const [help, setHelp] = useState(false);
  const [pending, setPending] = useState<Options | null>(null);
  const [issue, setIssue] = useState<SaveIssueV2 | null>(slot.issue);
  const [restored, setRestored] = useState(!!game);
  const [saving, setSaving] = useState(false);
  const introPlayed = useRef(false);
  const identity = useRef(slot.identity);
  const queue = useRef<Change[]>([]);
  const writing = useRef(false);
  const blocked = useRef(false);
  const [generation, setGeneration] = useState(0);

  // 先显示确定的金额。失焦调价紧跟营业时，必须按原顺序落盘。
  // 写入失败停在该项，重试从队首恢复，避免再次执行已成功的进货或结算。
  const flush = useCallback(async () => {
    if (writing.current || blocked.current) return;
    writing.current = true;
    setSaving(true);
    try {
      while (queue.current.length) {
        const change = queue.current[0];
        const result =
          change.type === 'start'
            ? await slot.start(identity.current, change.game, identity.current ? null : slot.replacement)
            : await slot.commit(identity.current!, change);
        if (!result.ok) {
          blocked.current = true;
          setIssue(result.issue);
          return;
        }
        identity.current = { runId: result.saved.runId, revision: result.saved.revision };
        queue.current.shift();
      }
      setIssue(null);
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }, [slot]);
  const commit = (next: GameState, change: Change) => {
    setRestored(false);
    setGame(next);
    queue.current.push(change);
    void flush();
  };
  const readWeek = useCallback(
    async (week: number) => {
      if (!identity.current || queue.current.length) throw new Error('尚未保存');
      const result = await slot.readHistory(
        identity.current.runId,
        week * 7 + 1,
        Math.min(7, (game?.totals.daysOperated ?? 0) - (week - 1) * 7),
      );
      if (!result.ok) throw new Error('无法核对本周账目');
      return result.records;
    },
    [slot, game?.totals.daysOperated, saving, issue],
  );

  useLayoutEffect(() => {
    if (view === 'home') introPlayed.current = true;
    if (view !== 'game' || !game?.pendingReceipt) window.scrollTo(0, 0);
  }, [view, game?.pendingReceipt, generation]);
  const start = ({ storeId, duration, difficulty }: Options) => {
    if (slot.issue === 'unreadable') return;
    const fresh = createGame(storeId, createUiSeed(), duration, difficulty);
    setStore(storeId);
    setGeneration((n) => n + 1);
    setPending(null);
    commit(fresh, { type: 'start', game: fresh });
    setView('game');
  };
  const home = () => {
    if (game) setStore(game.storeId);
    setView('home');
  };
  const warning = issue && (
    <div className="storage-warning" role="alert">
      {issue === 'failed' ? (
        <>
          本次进度未保存，刷新会丢失未保存的操作。
          <button
            className="btn btn--text"
            onClick={() => {
              blocked.current = false;
              void flush();
            }}
          >
            重试保存
          </button>
        </>
      ) : issue === 'conflict' ? (
        <>
          本地存档已更新。本页操作未保存，载入会放弃本页未保存的进度。
          <button className="btn btn--text" onClick={() => location.reload()}>
            载入最新存档
          </button>
        </>
      ) : (
        <>
          {issue === 'invalid' ? '本地账目未通过核对，请检查存档。' : '暂时无法读取本地存档，已暂停开店。'}
          <button className="btn btn--text" onClick={() => location.reload()}>
            重新读取
          </button>
        </>
      )}
    </div>
  );
  return (
    <>
      <span className="sr-only" data-saved={!saving && !issue}>
        {saving ? '保存中' : issue ? '未保存' : '已保存'}
      </span>
      {view === 'legacy' && legacy.saved ? (
        <LegacyBook state={legacy.saved} onHome={home} />
      ) : view === 'home' || !game ? (
        <StartScreen
          saved={game}
          selectedStoreId={store}
          onSelectStore={setStore}
          legacy={
            legacy.saved ? (
              <button className="btn btn--text" onClick={() => setView('legacy')}>
                查看旧账 · 只读
              </button>
            ) : legacy.issue ? (
              '旧账暂时无法读取'
            ) : null
          }
          onContinue={() => {
            setRestored(true);
            setView('game');
          }}
          onStartNew={(storeId, duration, difficulty) => {
            const options = { storeId, duration, difficulty };
            if (game || slot.identity || slot.replacement) setPending(options);
            else start(options);
          }}
          onOpenHelp={() => setHelp(true)}
          playIntro={!introPlayed.current}
          storageWarning={warning}
        />
      ) : (
        <GameScreen
          key={generation}
          state={game}
          onStateChange={commit}
          onHome={home}
          readWeek={readWeek}
          restored={restored}
          onHelp={() => setHelp(true)}
          onRequestNewGame={() =>
            setPending({ storeId: game.storeId, duration: game.duration, difficulty: game.difficulty })
          }
          storageWarning={warning}
        />
      )}
      <ConfirmNewDialog
        open={pending !== null}
        existing={game}
        storeId={pending?.storeId ?? store}
        duration={pending?.duration}
        difficulty={pending?.difficulty}
        onCancel={() => setPending(null)}
        onConfirm={() => pending && start(pending)}
      />
      <HelpDialog open={help} onClose={() => setHelp(false)} />
    </>
  );
}
