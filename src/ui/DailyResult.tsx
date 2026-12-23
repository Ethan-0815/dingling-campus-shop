import { useEffect, useEffectEvent, type CSSProperties } from 'react';
import type { DayRecord } from '../game/v2';
import { profitWord, signedJiao } from './format';
import './daily-result.css';

// 固定纸屑的位置与落速，自动保存完成时重绘也不重新撒花。
const pieces = Array.from({ length: 72 }, (_, i) => ({
  left: (i * 37 % 100) + '%',
  animationDelay: ((i * 137 % 1150) - 700) + 'ms',
  animationDuration: (1350 + i * 53 % 620) + 'ms',
  '--drift': (i * 43 % 170 - 85) + 'px',
  '--spin': (i % 2 ? 1 : -1) * (340 + i * 79 % 540) + 'deg',
} as CSSProperties));

export function DailyResult({ record, titleId, onSkip }: {
  record: DayRecord;
  titleId: string;
  onSkip: () => void;
}) {
  const advance = useEffectEvent(onSkip);
  useEffect(() => {
    const timer = window.setTimeout(() => advance(), 2000);
    return () => window.clearTimeout(timer);
  }, []);
  const tone = record.profit > 0 ? 'profit' : record.profit < 0 ? 'loss' : 'even';
  return (
    <button type="button" className="daily-result" data-tone={tone} onClick={onSkip} data-autofocus="true">
      {tone === 'profit' && (
        <span className="confetti" aria-hidden="true">
          {pieces.map((style, i) => <i key={i} style={style} />)}
        </span>
      )}
      <div className="result-slip">
        <span className="result-date">叮铃小店 · 第 {record.day} 天</span>
        <h2 className="result-word" id={titleId}>今日{profitWord(record.profit)}</h2>
        <strong>{signedJiao(record.profit)}</strong>
        <span className="result-seal" aria-hidden="true">打烊</span>
      </div>
      <span className="result-skip">点击查看今日小票 →</span>
    </button>
  );
}
