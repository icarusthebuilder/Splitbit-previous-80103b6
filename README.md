# Splitbit

> A daily public receipt of who wins and who pays in Solana's long tail.

Every day, Splitbit takes the previous day's new Solana token launches and measures who captured the profit: **developers, snipers, smart money or retail**. The data is CoinGecko onchain data. It publishes:
- a daily report with a plain-language "What this means" section, and how concentrated the profit was: when one or two launches made most of it, the report says so and shows the typical launch next to the pooled numbers
- a **Launchpad Fairness Score** league table
- shareable cards and embeddable charts
- **"Where do I stand?"**, which places any wallet in the distribution, with a "Share my result" card

Built for *Long Tail: a CoinGecko API Hackathon on Solana*, in the Analytics, Data & Media track.

**Live demo:** _coming soon_ · **Demo video:** _coming soon_

| | |
|---|---|
| ![Daily report](docs/screenshots/report.png) | ![Launchpad Fairness league](docs/screenshots/launchpads.png) |
| **Daily report.** Who cashed out the profit, how concentrated it was, what it means. | **Launchpad Fairness Score.** Tokens behind each score; small samples are flagged and listed last. |
| ![Token breakdown](docs/screenshots/token.png) | ![Where do I stand?](docs/screenshots/stand.png) |
| **Token breakdown.** Every observed wallet with its role, first-buy time and PnL. | **Where do I stand?** Any wallet against retail in the same launches, with a share card. |

Screenshots: the real report of 8 Dec 2026 (launches of 6 Dec), from the collector's own database.

---

## Status

| Part | State |
|---|---|
| Launch watcher + early trade capture (+2, +10, +30 min) | ✅ running |
| 24h measurement, wallet classification, 7d survival, smart-money list | ✅ running |
| Daily report, Launchpad Fairness Score, "What this means", X thread | ✅ |
| Web app: report, league, token breakdown, "Where do I stand?", embeds | ✅ |
| Share cards (`/api/v1/og/:date.png`, `/api/v1/og/stand/:wallet.png`) and link previews | ✅ |
| Memo commit of each report's hash on Solana mainnet | ✅ |
| Connect a Solana wallet in "Where do I stand?" (read-only) | ✅ |
| Production deploy: one VPS runs the site, the API and the collector (systemd + nginx, see [docs/DEPLOY.md](docs/DEPLOY.md)) | ✅ |

## Run it

Requirements: Node.js ≥ 22.12 (26 LTS recommended) and npm. Every step below is free.

**1. Without any API key (2 minutes)**

```bash
git clone <repo-url> splitbit && cd splitbit
npm install
npm test                    # the whole pipeline on stubbed CoinGecko responses
VITE_API_BASE=<live-url>/api/v1 npm run dev
```

The last line runs the app on http://localhost:5173 and points its pages at the live API, so you see real reports without collecting data yourself. The live API is public and read-only and accepts requests from `localhost:5173`.

**2. With a CoinGecko Analyst key** (the endpoints used need the Analyst plan)

```bash
cp .env.example .env        # put your key in COINGECKO_API_KEY
npm run dry-run -w @splitbit/app -- 12   # measure 12 real tokens that are 24h old, print their report (nothing stored)
npm run dev                 # site + API on :5173 on your own (empty) database
```

Set `JOBS_ENABLED=true` in `.env` to collect data yourself. That uses about 2–3k calls a day, and the first report appears two days later, because each launch is measured at 24h.

| Command | What it does |
|---|---|
| `npm test` / `npm run typecheck` | Test suite (no key needed) / type-check every package |
| `npm run build && npm start` | One Node process (the built Nuxt app) serves the site, the API and, with `JOBS_ENABLED=true`, the collector |
| `npm run probe` | Checks your key and saves the response shape of every endpoint to `data/probe/` (gitignored) |
| `npm run wallet:new -w @splitbit/app` | Creates the dedicated Memo wallet, saves its key to `.env`, prints only its address |
| `npm run wallet:airdrop -w @splitbit/app` | devnet: funds that wallet with free SOL (or points you to https://faucet.solana.com). mainnet: prints its address and balance |
| `npm run health` | Read-only collector check: launches per hour, pipeline queue, job errors, sync lag, Memo wallet balance, CoinGecko credits left |

## How it works

**Stack.** One [Nuxt 4](https://nuxt.com) app in `apps/app`: the site is a Vue 3 SPA (`app/`, Tailwind 4, charts as plain SVG/HTML), the API is Nitro routes (`server/api/v1`), and the data jobs start from a Nitro plugin (`server/plugins/boot.ts`) with node-cron. The pipeline itself is framework-free TypeScript in `server/lib` (Drizzle + libSQL, zod), shared with `packages/core` (CoinGecko client, Solana helpers) and `packages/shared` (API types).

```
every 2 min   watcher       megafilter (newest pools ≥ $5k liquidity) + new_pools → launches
                            ≤ 150 a day are sampled, spread by hour and launchpad
+2/+10/+30m   earlyTrades   pool trades → the first buyers of each sampled launch
+24h (+30h)   measure24h    token info, top traders, top holders, launch-minute candles, pool state
                            → every observed wallet gets a role and a PnL
+7d           measure7d     pools/multi → 7-day survival
hourly        dailyReport   cohort of two days ago, once fully measured (01:00–08:00 UTC) → report, Fairness Scores, insights, thread; final once published
:10 and :40   commitReports SHA-256 of each new report → Solana Memo
```

Every number on the site comes from stored measurements; a day without measured tokens gets no report.

**Deployment.** The collector runs on one machine with the CoinGecko key and a local SQLite database. Every 15 minutes the `syncPublic` job copies only what the site shows (reports, Fairness Scores, measured tokens, wallet roles) to an online libSQL database (Turso). The public site reads that database and holds no CoinGecko key, so it stays up when the collector machine is off. Details: [docs/DEPLOY.md](docs/DEPLOY.md).

```
collector (CoinGecko key) → local SQLite ──sync every 15 min──▶ Turso ◀── site (no key)
```

## API

All routes are `GET`, under `/api/v1`.

| Route | Returns |
|---|---|
| `/health`, `/health/ready` | Liveness / database readiness |
| `/status` | Job runs, launches collected, reports published |
| `/reports?limit=` | Published reports (newest first) |
| `/reports/latest`, `/reports/:date` | One full report |
| `/launchpads?window=7d\|30d` | Fairness league table |
| `/launchpads/:id?days=30` | One launchpad's daily history |
| `/tokens/:mint/breakdown` | PnL by role and the biggest wallets of one sampled token, with sources |
| `/wallets/:address/stand?days=7` | Where a wallet stands against retail in the same launches (rate limited) |
| `/wallets/examples` | Three wallets from the latest report (a sniper, a retail winner, a retail loser) to try "Where do I stand?" with |
| `/methodology` | Definitions, formulas, parameters, limitations |
| `/og/:date.png`, `/og/latest.png` | 1200×630 share card |

## How CoinGecko API is used

CoinGecko onchain (GeckoTerminal) data on the Analyst plan is the only market data source.

| Endpoint | What it powers |
|---|---|
| `GET /onchain/pools/megafilter` (`networks=solana`, `sort=pool_created_at_desc`, `reserve_in_usd_min`) | Finding new launches with real liquidity: the sample |
| `GET /onchain/networks/solana/new_pools` | Counting every launch per launchpad ("launches seen") |
| `GET /onchain/networks/solana/pools/{pool}/trades` | The first buyers at +2, +10 and +30 min: sniper detection, entry timing |
| `GET /onchain/networks/solana/tokens/{mint}/info` | Creator address and holding, GT score, holder distribution, graduation and migrated pool |
| `GET /onchain/networks/solana/tokens/{mint}/top_traders` (`traders=max`, `include_address_label`) | Realized and unrealized PnL of up to 50 traders, KOL / smart-money labels |
| `GET /onchain/networks/solana/tokens/{mint}/top_holders` (`include_pnl_details`) | Current holders' unrealized PnL, LP accounts to exclude |
| `GET /onchain/networks/solana/pools/{pool}` | Launch time of a pump.fun token's bonding curve; liquidity at 24h |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/{minute,hour}` (`before_timestamp`) | Launch-hour minute candles and first-day hourly candles for the price-based sniper test |
| `GET /onchain/networks/solana/pools/multi/{pools}` | 7-day survival, 30 pools per call |

Each measurement stores the endpoints and fetch times it used; token pages list them as sources. The app stores derived fields only, never raw responses, and shows aggregates and analysis.

## How Solana is used

- **Solana onchain data is the subject.** The app tracks launches on pump.fun, PumpSwap (direct), Meteora DBC, Bonk/LaunchLab, Bags and Moonshot, and the wallets that traded them. A pump.fun token found after graduation is traced back to its bonding curve, whose address is derived with `@solana/kit` (PDA of `["bonding-curve", mint]` under the pump.fun program). That gives the real launch time used to detect snipers.
- **Wallets.** In "Where do I stand?" you can connect Phantom, Solflare, Backpack or any Wallet Standard wallet. Only the public address is read: nothing is signed and nothing is paid. You can also paste any address.
- **Programs.** Each daily report's SHA-256 is written with the Memo program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) from a dedicated wallet. The live site commits on **mainnet** from the project wallet [`5aBp…4gGc`](https://solscan.io/account/5aBp4D7sFgAasfDX7Y4ET8Sqh4ckX491abJk38wJ4gGc), which only signs these memos and was funded from the team's wallet (the transfer is visible on Solscan). Each memo costs about 0.0000066 SOL, including a small priority fee, and a report is never committed twice (earlier memos of the wallet are checked first). `SOLANA_CLUSTER` defaults to devnet, so a fresh clone never spends real SOL. The report page links the transaction on Solscan. To verify a report, hash its JSON without the `commit` field and compare it with the memo.
- Wallet and token links go to Solscan.

## Methodology

Roles, first match wins:
- **Developer:** the creator address CoinGecko reports.
- **Sniper:** either a buy captured within 60s of launch, or an average buy price inside the first 60s' price range and below every later price of the first 24h, so only available in the first 60s (confidence 0.7).
- **Smart money:** a CoinGecko address label, or $10+ of PnL in each of 3 or more cohort tokens over 14 days.
- **Retail:** everyone else. LP, pools, programs and dust wallets (under $1 at stake: bots that buy cents of every new token) are excluded.

Sample: up to ~150 liquid launches (≥ $5k) a day, stratified by hour and launchpad. Each launchpad is guaranteed its first launch of every hour (up to 20 a day), so smaller launchpads are measured too and over-represented. Overall numbers describe the sample; the launchpad league compares like with like. Each launch is traced to its first pool (pump.fun bonding curve, or the token's earliest pool), which names its launchpad and launch time; later pairs of older tokens are excluded.

Formulas:
- **Profit (who got paid):** positive realized PnL, money actually cashed out. Paper gains are not paid: on a bonding curve CoinGecko values unsold supply at the last trade.
- **Role profit share:** profit of the role ÷ all profit.
- **Losses and wallet PnL:** realized + unrealized at 24h; per token, unrealized gains are capped at the pool's liquidity.
- **Retail underwater:** retail wallets with PnL < 0 ÷ retail wallets with known PnL.
- **Fairness Score:** 100 × [0.5 × (1 − insider share) + 0.3 × (1 − retail underwater) + 0.2 × survival 24h].
- **Survived 24h:** at least $1,000 of liquidity (and a quarter of the liquidity at discovery) and at least $1,000 traded in hours 18–24. The volume test matters on bonding curves, where reported liquidity follows the price even when nobody trades.

Methodology v2 (8 Dec 2026) made these rules after the first real report showed paper gains of millions on nearly empty pools; that report was corrected from the stored 24h values with `npm run recheck -w @splitbit/app` before any report was committed, and the change is listed on `/methodology`. Methodology v3 (9 Dec 2026) added the volume test to survival, after the second report counted untraded bonding-curve tokens as survivors; both reports were regenerated before either was committed. A published report is final: it waits until its cohort is fully measured (at the latest 08:00 UTC) and is never regenerated by a restart.

The full definitions, parameters and limitations are at [`/methodology`](http://localhost:5173/methodology) and in [docs/SPEC.md](docs/SPEC.md).

Brand story, voice and visual identity: [docs/LORE.md](docs/LORE.md).

## What's new / related work

One-off studies show how much of pump.fun goes to insiders. Dashboards track launch counts and graduation rates, and survival indexes track how many tokens last. Splitbit is a **daily, per-role profit attribution** with an open methodology, a launchpad league, a lookup for your own wallet, and a hash of each report on Solana.

## Attribution

[Powered by CoinGecko API](https://www.coingecko.com/en/api) · [On-chain data provided by GeckoTerminal](https://www.geckoterminal.com). This is an independent project, not affiliated with or endorsed by CoinGecko.

## License

MIT
