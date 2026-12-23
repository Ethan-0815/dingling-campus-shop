import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './icons';

/** 与 styles.css 中 modal-panel 的退出时长保持一致。 */
const EXIT_MS = 260;

// 退场只保留画面。inert 拦截用户操作，捕获阶段再挡住直接派发到旧按钮的事件。
function blockExitEvent(event: SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export function instantModal() {
  return document.documentElement.hasAttribute('data-keyboard') ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function visibleFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) => {
    if (element.hasAttribute('disabled') || element.getAttribute('aria-hidden') === 'true') return false;
    if (element.closest('[hidden]') !== null) return false;
    return element.getClientRects().length > 0;
  });
}

export interface ModalProps {
  open: boolean;
  /** 提供时：Escape、关闭按钮以及允许时的点击遮罩会调用它。
   *  忙碌或必须明确点按钮的结算瞬间不传，即可锁住退出路径。 */
  onClose?: () => void;
  labelledBy: string;
  describedBy?: string;
  children: ReactNode;
  panelClassName?: string;
  layerClassName?: string;
  closeOnBackdrop?: boolean;
  showCloseButton?: boolean;
  closeLabel?: string;
}

/**
 * 自绘模态层：焦点移入、Tab 陷阱、Escape、焦点恢复、背景 inert 和滚动锁。
 * 退出期间保留最后一次内容；快速重开由取消计时器处理，不会卡在第二次操作。
 */
export function Modal({
  open,
  onClose,
  labelledBy,
  describedBy,
  children,
  panelClassName,
  layerClassName,
  closeOnBackdrop = true,
  showCloseButton = true,
  closeLabel = '关闭',
}: ModalProps) {
  const [rendered, setRendered] = useState(open);
  const [phase, setPhase] = useState<'open' | 'closed'>('closed');
  const panelRef = useRef<HTMLDivElement>(null);
  const lastChildrenRef = useRef<ReactNode>(children);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  if (open) lastChildrenRef.current = children;
  const stableChildren = open ? children : lastChildrenRef.current;

  // 进入：挂载后从 closed 过渡到 open。
  useEffect(() => {
    if (!open) return;
    setRendered(true);
    if (instantModal()) {
      setPhase('open');
      return;
    }
    setPhase('closed');
    const raf = window.requestAnimationFrame(() => {
      setPhase('open');
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  // 退出：先回到 closed，等淡出完成再卸载。
  useEffect(() => {
    if (open || !rendered) return;
    setPhase('closed');
    if (instantModal()) {
      setRendered(false);
      return;
    }
    const timer = window.setTimeout(() => setRendered(false), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  // 挂载期间锁住页面滚动并把应用根设为 inert；退出动画也保持锁定。
  useEffect(() => {
    if (!rendered) return;
    const body = document.body;
    const root = document.getElementById('root');
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingRight;
    const scrollbarGap = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbarGap > 0) body.style.paddingRight = `${scrollbarGap}px`;
    body.style.overflow = 'hidden';
    const rootWasInert = root?.hasAttribute('inert') ?? false;
    if (root && !rootWasInert) root.setAttribute('inert', '');
    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPadding;
      if (root && !rootWasInert) root.removeAttribute('inert');
    };
  }, [rendered]);

  // 记住触发者，等真正卸载时归还焦点。等待一帧，让根元素的 inert 先解除。
  useEffect(() => {
    if (!rendered) return;
    const active = document.activeElement;
    restoreFocusRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
    return () => {
      const previous = restoreFocusRef.current;
      if (!previous) return;
      window.requestAnimationFrame(() => {
        if (previous.isConnected) {
          try {
            previous.focus({ preventScroll: true });
          } catch {
            // 触发者已被卸载时无需报错。
          }
        }
      });
    };
  }, [rendered]);

  // 进入时把焦点交给显式指定的元素，否则交给第一个可操作控件；都没有时落在对话框本身。
  useEffect(() => {
    if (!open || !rendered) return;
    const raf = window.requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const preferred = panel.querySelector<HTMLElement>('[data-autofocus="true"]');
      const target = preferred ?? visibleFocusable(panel)[0] ?? panel;
      target.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, rendered]);

  // 额外的焦点守护：即使有脚本把焦点移出去，也拉回对话框。
  useEffect(() => {
    if (!open || !rendered) return;
    const handleFocusIn = (event: FocusEvent) => {
      const panel = panelRef.current;
      if (!panel) return;
      if (event.target instanceof Node && !panel.contains(event.target)) {
        panel.focus({ preventScroll: true });
      }
    };
    document.addEventListener('focusin', handleFocusIn);
    return () => document.removeEventListener('focusin', handleFocusIn);
  }, [open, rendered]);

  if (!rendered) return null;

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      if (onClose) {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
      return;
    }
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const items = visibleFocusable(panel);
    if (items.length === 0) {
      event.preventDefault();
      panel.focus({ preventScroll: true });
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !(active instanceof Node) || !panel.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !(active instanceof Node) || !panel.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className={`modal-layer${layerClassName ? ` ${layerClassName}` : ''}`}
      data-phase={phase}
      data-modal-root="true"
      inert={!open}
      onClickCapture={open ? undefined : blockExitEvent}
      onMouseDownCapture={open ? undefined : blockExitEvent}
      onKeyDownCapture={open ? undefined : blockExitEvent}
    >
      <div
        className="modal-backdrop"
        aria-hidden="true"
        onMouseDown={(event) => {
          if (closeOnBackdrop && onClose && event.target === event.currentTarget) onClose();
        }}
      />
      <div
        ref={panelRef}
        className={`modal-panel${panelClassName ? ` ${panelClassName}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      >
        {showCloseButton && onClose && (
          <button type="button" className="modal-close" onClick={onClose} aria-label={closeLabel}>
            <CloseIcon size={22} />
          </button>
        )}
        {stableChildren}
      </div>
    </div>,
    document.body,
  );
}
