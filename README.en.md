[中文](README.md) | [English](README.en.md)

# Dingling Campus Shop

Run a small shop by the school gates. Read the campus news, set prices, and buy stock before opening. At closing, check the receipt to see what you earned, how much cash you have, and what you can sell tomorrow. Sports day can boost drink sales, rain can reduce foot traffic, and a 30% discount can help clear goods before they expire.

[Play online](https://ethan-0815.github.io/dingling-campus-shop/) · [GitHub releases](https://github.com/Ethan-0815/dingling-campus-shop/releases/latest) · [Download the Windows game ZIP](https://github.com/Ethan-0815/dingling-campus-shop/releases/download/v2.0.0/dingling-campus-shop-v2.0.0-windows.zip) · [Download the full project ZIP](https://github.com/Ethan-0815/dingling-campus-shop/archive/refs/heads/main.zip)

This project answers the campus shop simulation prompt in the Extreme Vibe Coding individual competition. It is a single-player, turn-based game with a Chinese interface for desktop and mobile browsers. It requires no account or backend service and saves progress in your browser.

![Hand-drawn shopfront and shop selection](docs/screenshots/v2/01-home.png)

## Quick start

| How to play | What to do |
| --- | --- |
| Online on desktop or mobile | Open the game on [GitHub Pages](https://ethan-0815.github.io/dingling-campus-shop/). |
| Offline on Windows | Install Node.js 22.12 or later, download the Windows game ZIP, extract it in full, and double-click `双击启动.cmd`. The launcher serves the bundled `dist/` without running `npm ci`. If Node.js is missing, it opens the online game, which requires an internet connection. |
| Locally on other systems | Install Node.js 22.12 or later and extract the full project ZIP. Run `node scripts/start.mjs` from the project root, then open the [local game](http://127.0.0.1:4175/). |

Keep the terminal open while playing locally. Closing it stops the service. Open the game through the launcher at [http://127.0.0.1:4175/](http://127.0.0.1:4175/). Browsers may block scripts when you open `dist/index.html` directly.

## Your first run

1. **Choose a shop, duration, and difficulty.** Play for 7, 14, or 30 days, or run the shop indefinitely. Easy mode gives you more starting cash, lower rent, and steadier demand. Standard uses the amounts in the table below. Hard mode gives you less starting cash, higher rent, and more variable demand.
2. **Read the campus news, then set prices.** Check the day's event and each product's market reference price before opening. Prices are whole yuan from 1 to 99. Press Enter or move focus away to confirm a change. Press Esc to cancel an unconfirmed edit. Watch the unit margin, expected demand, and demand range as you adjust prices.
3. **Restock based on what you have.** Current stock includes leftovers and today's purchases. Today's purchases count only the units you bought that day. If you have 4 units and expect to sell 10, buying 6 brings stock to 10. Confirming an order deducts cash immediately. Orders that exceed available cash or storage are rejected in full. Leave enough cash for rent.
4. **Handle expiring stock, then open.** Follow the expiry notice to the warehouse to inspect batches and apply a 30% markdown to eligible goods. Click **开始营业** (Open for business), then check the profit or loss and its explanation on the receipt.
5. **Collect the receipt to move on.** Cash, unexpired stock, prices, and debts carry into the next day. At the end of a fixed-length run, the final ledger lets you browse daily results by week. You can end an endless run before opening for the day.

| Shop | Products | Standard starting cash | Standard daily rent |
| --- | --- | ---: | ---: |
| Drinks | Bottled water, lemon tea, carton milk, cola, sports drinks | ¥130 | ¥59 |
| Stationery | Gel pens, notebooks, folders, erasers, correction tape | ¥110 | ¥47 |
| Convenience | Bread, bottled milk, chips, instant noodles, chocolate | ¥110 | ¥53 |
| Fruit | Apples, bananas, oranges, grapes, strawberries | ¥120 | ¥59 |
| Bookshop | Study guides, novels, comics, magazines, workbooks | ¥165 | ¥59 |

[Dashboard](docs/screenshots/v2/02-dashboard-full.png) · [Warehouse](docs/screenshots/v2/10-warehouse.png) · [Daily receipt](docs/screenshots/v2/03-receipt.png) · [Final ledger](docs/screenshots/v2/05-summary-full.png) · [Mobile dashboard](docs/screenshots/v2/08-mobile-dashboard.png)

## Shop rules

| Rule | How it works |
| --- | --- |
| Demand and campus events | Twelve campus events can affect foot traffic, product demand, or market reference prices. The interface displays expected demand to one decimal place. Settlement uses full precision, and sales are capped by stock. The receipt compares demand with and without the event using the same prices and random draws. |
| Storage and shelf life | Products can take up different amounts of warehouse space. When there is no room for another unit, the purchase controls for that product are disabled. You can still set its price. The oldest batch of a product sells first. |
| Clearance and spoilage | Batches expiring today or tomorrow can sell for 70% of the final listed price. Clearance sales go first and draw from the same customers as regular sales. Expiring items can still sell on their expiry day. Any units left at closing are written off at purchase cost. |
| Rent and recovery | Rent is due on regular business days, even if the shop opens empty. Unpaid rent becomes debt. The shop can then enter a recovery period of up to three rent-free business days, with clearance available for all stock and one emergency credit opportunity per run. Remaining debt at the end of recovery causes bankruptcy. Recovery never extends a fixed-length run. |

**Daily net profit = sales revenue − cost of goods sold − spoilage − rent owed for the day.** Purchases show up in the cash ledger when paid. Saleable stock you have left stays in inventory at purchase cost. If you buy 10 bottles of water for ¥2 each and sell 6 for ¥3 each, revenue is ¥18, cost of goods sold is ¥12, and gross profit is ¥6. The remaining 4 bottles carry over at a total value of ¥8. In the standard drinks shop, with no other sales or spoilage that day, ¥59 in rent brings net profit to −¥53. Actual sales depend on market conditions.

See [gameplay and rules](docs/GAMEPLAY.md) for product parameters, the demand formula, and worked examples in Chinese.

## Saves and troubleshooting

- **Continue your last run.** Resume from the home screen in the same browser. Version 2.0 autosaves to one IndexedDB slot. Confirming a new run replaces it. A receipt awaiting collection is restored after a refresh. The legacy localStorage ledger is available in read-only mode from the home screen.
- **Your save is missing after switching addresses.** The online game, local launcher, development server, and production preview each have separate saves. Return to the original address in the same browser profile. Clearing site data deletes your save, and closing a private browsing window may discard it.
- **A save fails or another tab writes newer progress.** Keep the current page open and follow the prompt to retry saving or load the newer save. Use one tab per run to avoid conflicts.
- **The local page does not open.** Check that the ZIP is fully extracted and the launcher is still running. If another program is using port 4175, use the online edition or start a production preview separately.

## Run from source

Install Node.js 22.12 or later with npm and run these commands from the project root.

```sh
npm ci
npm run dev
```

The default development address is [http://127.0.0.1:5173/](http://127.0.0.1:5173/). Build the static site and start a production preview with the following commands.

```sh
npm run build
npm run preview
```

The default preview address is [http://127.0.0.1:4173/](http://127.0.0.1:4173/). A push to `main` triggers GitHub Actions to install dependencies from the lockfile, check TypeScript types, rebuild `dist/`, and deploy to Pages. [Pages workflow](.github/workflows/pages.yml) · [Deployment runs](https://github.com/Ethan-0815/dingling-campus-shop/actions)

| Path | Contents |
| --- | --- |
| [src/game/v2](src/game/v2/) | TypeScript game rules for products, events, market demand, inventory, and settlement. |
| [src/ui](src/ui/) | React screens, hand-drawn SVGs, animations, UI tests, and browser saves. |
| [scripts](scripts/) | Local static launcher, browser checks, layout checks, and simulations. |
| [dist](dist/) | Production build ready for static hosting, including the bundled [ZCOOL font license](public/ZCOOL-LICENSE.txt). |
| [docs](docs/) | Gameplay, demo, testing, and simulation documentation in Chinese. |

## Tests and project documentation

| Command | What it checks |
| --- | --- |
| `npm test` | Vitest unit tests for game rules, saves, and UI output. |
| `npm run test:v2` | Browser flows and simulator tests, including clearance, credit, and bankruptcy. |
| `npm run test:regression` | Regression checks for tab conflicts, price entry, save failures, and day transitions. |
| `npm run test:layout` | Layout and interaction across viewport sizes. |
| `npm run verify:browser` | Plays through seven days against a running local server. It uses the development URL by default. Set `APP_URL` to test the production preview. The script updates the verification screenshots. |
| `npm run simulate:v2` | Runs batch simulations and regenerates `docs/BALANCE_V2.json`. |

The browser scripts look for Edge or Chrome in common locations. Use `CHROME_PATH` to specify the executable. The verification report records 117 passing unit tests, 11 v2 checks, 12 regression checks, 19 viewport sizes, and 20 browser checks. [Verification report](docs/TEST_V2.md)

- The [live demo guide](docs/DEMO_SCRIPT.md) walks through opening a shop, buying stock, pricing, settlement, and carrying stock forward.
- The [balance report](docs/BALANCE_V2.md) and [simulation data](docs/BALANCE_V2.json) cover 1.05 million runs, comparing pricing, restocking, clearance, losses, and bankruptcy.
- The [AI collaboration log](CHAT_LOG.md) contains 154 messages in order, covering the brief, design decisions, development, fixes, release, and final verification.
