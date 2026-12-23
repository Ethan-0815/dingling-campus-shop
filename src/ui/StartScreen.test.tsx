import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createGame, EVENTS, settleDay, STORES } from '../game/v2';
import { ProductGlyph, EventGlyph, StoreMark } from './icons';
import { StartScreen } from './StartScreen';

const noop = vi.fn();
const props = {
  saved: null,
  selectedStoreId: 'drinks' as const,
  onSelectStore: noop,
  onContinue: noop,
  onStartNew: noop,
  onOpenHelp: noop,
  playIntro: false,
  storageWarning: null,
};

describe('v2 start screen', () => {
  it('便利店只有选店标记打勾，橱窗和商品面包都不带绿色勾章', () => {
    const home = renderToStaticMarkup(<StartScreen {...props} selectedStoreId="convenience" />);
    const bread = renderToStaticMarkup(<ProductGlyph productId="bread" />);
    expect(home.match(/class="ticket-chosen"[^>]*><svg/g)).toHaveLength(1);
    expect.soft(bread.match(/<circle[^>]*fill="#2E8B6C"|m39 18 3 3 5-6/g)).toBeNull();
    expect(home.match(/<circle cx="188" cy="302"|m184 302 3 3 5-6/g)).toBeNull();
  });

  it('gives each product, campus event and new shop its own illustration', () => {
    for (const store of STORES) {
      expect(renderToStaticMarkup(<StoreMark storeId={store.id} />)).toContain('<path');
    }
    const products = STORES.flatMap(store => store.products);
    const goods = products.map(({ id }) => renderToStaticMarkup(<ProductGlyph productId={id} />));
    const events = EVENTS.map(event => renderToStaticMarkup(<EventGlyph eventId={event.id} kind="mixed" />));
    expect(new Set(goods).size).toBe(25);
    expect(new Set(events).size).toBe(12);
    for (const selectedStoreId of ['fruit', 'books'] as const) {
      const html = renderToStaticMarkup(<StartScreen {...props} selectedStoreId={selectedStoreId} />);
      expect(html.match(/class="window-goods" data-visible="true"/g)).toHaveLength(1);
    }
  });

  it('keeps all five shops and their five illustrated products', () => {
    const html = renderToStaticMarkup(<StartScreen {...props} />);
    expect(html.match(/class="store-ticket\b/g)).toHaveLength(5);
    expect(html.match(/class="ticket-good"/g)).toHaveLength(25);
    expect(html).toContain('草莓');
    expect(html).toContain('练习册');
  });

  it('shows the saved mode and pending receipt independently from a new run', () => {
    const saved = settleDay(createGame('books', 15, null, 'hard'));
    const html = renderToStaticMarkup(<StartScreen {...props} saved={saved} legacy={<button>旧版手账</button>} />);
    expect(html).toContain('上次写到 · 困难 · 无限经营');
    expect(html).toContain('第 1 天的小票还没收下');
    expect(html).toContain('旧版手账');
    expect(html).toContain('用所选新店重新开局');
  });

  it('exposes duration and difficulty choices with documented defaults', () => {
    const html = renderToStaticMarkup(<StartScreen {...props} />);
    expect(html).toContain('7 天');
    expect(html).toContain('14 天');
    expect(html).toContain('30 天');
    expect(html).toContain('无限经营');
    expect(html).toContain('轻松');
    expect(html).toContain('标准');
    expect(html).toContain('困难');
    expect(html).toContain('aria-pressed="true">7 天');
    expect(html).toContain('aria-pressed="true">标准');
  });
});
