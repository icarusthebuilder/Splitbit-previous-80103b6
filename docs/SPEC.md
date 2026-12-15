# Splitbit: Analytics, Data & Media Track

> **A daily receipt of who wins and who pays in Solana's long tail.**

| | |
|---|---|
| Track | Analytics, Data & Media |
| Judge lens | "Original, accurate, would people share it?" Submit the tool, not an article. |
| Repo | this repository (`apps/app` — one Nuxt 4 app: SPA + Nitro API + jobs — and `packages/*`) |
| Status | Built. Collector running since 7 Dec 2026 00:54 WIB (6 Dec 17:54 UTC); first report 8 Dec 01:00 UTC. This document describes what is built. |

---

## 1. Summary
Every day, Splitbit:

1. Takes a cohort of new Solana token launches from CoinGecko onchain data.
2. Pulls realized and unrealized PnL for top traders and top holders, plus developer holdings and the earliest trades it captured live.
3. Classifies wallets as **developer**, **sniper**, **smart money** or **retail**.
4. Measures each group's share of the profit and the share of retail wallets that are underwater at 24h and 7d.

The results feed:
- a **Launchpad Fairness Score** league table (pump.fun, PumpSwap direct launches, Meteora DBC, LaunchLab, Bonk, Bags, Moonshot)
- embeddable live charts
- an auto-generated daily **share card** and X thread
- **"Where do I stand?"**, where anyone can paste a wallet and see their place in the distribution

The methodology is fully open.

**Form pitch:** *Splitbit is a daily public report on who captures the value of new Solana tokens (devs, snipers, smart money or retail), with a Launchpad Fairness Score, embeddable charts and shareable cards, powered by CoinGecko onchain data.*

---

## 2. Problem, users, novelty
**Problem.** "Most memecoin traders lose" is repeated everywhere, but nobody shows, **every day**, *who* captured the value and which launchpads are fairer. Existing work falls short:
- one-off studies (e.g. research threads)
- aggregate Dune dashboards (volume, launches)
- liquidity-only indices

**Users:**
- Crypto media and researchers: daily stats to quote.
- Retail traders: a reality check and "where do I stand?".
- Launchpads and the community: fairness accountability.

**Novelty:**

| Existing | Gap | Splitbit |
|---|---|---|
| Launch / survival stats | Count tokens, not who profits | **Profit share by role** |
| Wallet PnL trackers | One wallet at a time | Distribution across a whole daily cohort |
| Official example "launchpad survival study" | Liquidity survival | Value distribution + a fairness league table, daily and live |

---

## 3. Features
### MVP (all built)
| # | Feature | What it does |
|---|---|---|
| F1 | **Launch watcher** | Every 2 min: megafilter (newest pools ≥ $5k liquidity) feeds the sample; new_pools is counted for "launches seen". Only launches on a launchpad venue count (§10.4). Schedules the early-trade captures. |
| F2 | **Early trade capture** | At +2, +10 and +30 min after pool creation it stores the pool's trades (wallet, time, USD, price, seconds after launch). The trades endpoint keeps only the latest 300, so first buyers must be caught live. |
| F3 | **24h measurement** | At each token's 24h mark: token info, top_traders, top_holders, token pools (launch tracing), launch-minute OHLCV, pool state. Empty lists → retry at 30h, then excluded. 7d: pools/multi survival refresh. |
| F4 | **Wallet classification** | One role per wallet per token: developer / sniper / smart money / retail (§10.1), with a confidence value |
| F5 | **Daily report** | Hourly from 01:00 UTC: report for cohort D−2 once every sampled launch is measured (at the latest 08:00 UTC). Final once published: a restart never regenerates it. Totals, profit share by role, % retail underwater, survival, launchpad table, most lopsided launches, profit concentration (top launches' share, typical-launch median insider share), "What this means" insights, headline, X thread. When one or two launches made at least half of the profit, the headline says so instead of quoting the pooled share. |
| F6 | **Launchpad Fairness Score** | 0–100 per launchpad per day; 7-day and 30-day league (token-weighted means) |
| F7 | **Report website** | `/` latest report, `/r/:date`, `/archive`, `/launchpads`, `/launchpads/:id`, `/methodology` |
| F8 | **Share card + thread** | 1200×630 PNG per report (`/api/v1/og/:date.png`), link previews on `/` and `/r/:date`, "Post on X" + "Copy thread"; every number comes from the report |
| F9 | **Embeds** | `/embed/roles`, `/embed/fairness`, `/embed/underwater` (`?date=`; uses the same light palette as Home), with attribution; "Embed chart" button gives the iframe snippet |
| F10 | **Where do I stand?** | Paste a wallet or connect one (Wallet Standard, read-only) → role, PnL and percentiles per token and overall; "Share my result" with its own card (`/api/v1/og/stand/:wallet.png`) and link preview |

### Stretch
| # | Feature | Status |
|---|---|---|
| S1 | Report hash committed with the Solana Memo program | Built (mainnet on the live site; devnet by default) |
| S2 | Token drill-down page `/t/:mint` | Built, with the CoinGecko calls behind each token listed as sources |
| S3 | Post to X | Built as X web intent (no paid X API) |
| S4 | Weekly digest | Not built |

---

## 4. Architecture & flow
```mermaid
flowchart LR
  CG1[megafilter / new_pools] --> W[watcher 2m]
  W --> L[(launches)]
  L --> E[earlyTrades\n+2 / +10 / +30 min] --> CG2[pool trades]
  L --> M24[measure24h] --> CG3[info, top_traders, top_holders,\ntoken pools, OHLCV minute+hour, pool]
  M24 --> CLS[classifier] --> R[(wallet_roles)]
  R --> AGG[dailyReport hourly, once cohort measured] --> REP[(reports, launchpad_daily)]
  REP --> API[Nitro API /api/v1] --> WEB[Nuxt SPA + share cards + embeds]
  REP -. commitReports .-> MEMO[Solana Memo]
  REP -. syncPublic, optional .-> TURSO[(online DB for the deployed site)]
```
**Data maturity:** the report published on day D covers launches of D−2. A launch at 23:59 UTC on D−1 reaches its 24h mark at 23:59 on D, after the 01:00 run, so D−1 cannot be complete yet. The first report (8 Dec) is partial because collection started at 17:54 UTC on 6 Dec; 9 Dec is the first full day.

**Deploy:** one VPS runs a single process (systemd service behind nginx) that serves the site and the API and runs the collector on a local SQLite file. Optionally, the collector's optional `syncPublic` job copies the published data to an online libSQL database (Turso) that the site reads. See `docs/DEPLOY.md`.

---

## 5. Tech stack & repo
- One **Nuxt 4** app (`ssr: false`) in an all-in-one layout: the site is a Vue 3 SPA, the API is Nitro routes, and the data jobs start from a Nitro plugin. One process in development and in production.
- Pipeline and jobs: framework-free TypeScript in `server/lib`, Drizzle + libSQL (SQLite file locally, Turso optional), node-cron, zod
- Web: Vue 3 + Tailwind v4, charts as plain SVG/HTML following the dataviz guidelines
- Link previews: the SPA shell gets each report's (or wallet's) title and share card through Nitro's `render:html` hook
- Share cards: satori (the engine behind `next/og`) + resvg, Inter and Source Serif 4
- Solana: `@solana/kit` (PDA derivation, Memo transactions), Wallet Standard (connect)
- Headlines and insights are templates filled from the report numbers (no LLM, so nothing can be invented)

```
apps/app/
  app/              pages (file routes), layouts (default, bare for embeds), views, components, utils
  server/api/v1/    one Nitro route file per endpoint
  server/plugins/   boot (database, migrations, jobs), meta (link previews)
  server/lib/
    api/            reports, launchpads, tokens, wallets, og, meta (route logic, framework-free)
    jobs/           watcher, earlyTrades, measure (24h, 7d, smart wallets), report (daily + Memo commit), sync
    pipeline/       launchpad, sampling, parse, measure, classify, survival, aggregate, insights
    og/             share cards
  scripts/          probe, dry-run, health, recheck, wallet:new, wallet:airdrop
  test/             vitest; route tests mount the real Nitro route files on h3
packages/core/      CoinGecko client, attribution, Solana (PDA, Memo)
packages/shared/    API types
```

---

## 6. CoinGecko endpoints used
| # | Endpoint | Plan | Purpose | When |
|---|---|---|---|---|
| 1 | `/onchain/pools/megafilter?networks=solana&sort=pool_created_at_desc&reserve_in_usd_min=5000` | Analyst | Liquid new pools → the sample | every 2 min |
| 2 | `/onchain/networks/solana/new_pools` | Demo | All new pools → launches seen per launchpad | every 2 min |
| 3 | `/onchain/networks/solana/pools/{pool}/trades` | Demo | First buyers (sniper detection, entry timing) | +2 / +10 / +30 min |
| 4 | `/onchain/networks/solana/tokens/{mint}/info` | Demo | Developer address, launchpad details, migration pool | 24h |
| 5 | `/onchain/networks/solana/tokens/{mint}/top_traders?traders=max&include_address_label=true` | Analyst | Realized + unrealized PnL per wallet, labels | 24h |
| 6 | `/onchain/networks/solana/tokens/{mint}/top_holders?holders=40&include_pnl_details=true` | Analyst | Holders' PnL, LP accounts to exclude | 24h |
| 7 | `/onchain/networks/solana/tokens/{mint}/pools` | Demo | Launch tracing: the token's earliest pool | 24h (non-pump.fun) |
| 8 | `/onchain/networks/solana/pools/{pool}` | Demo | Bonding-curve creation time; liquidity and price now | 24h |
| 9 | `/onchain/networks/solana/pools/{pool}/ohlcv/{minute,hour}?before_timestamp=` | Demo | Launch-hour minute candles + first-day hourly candles → sniper price band | 24h |
| 10 | `/onchain/networks/solana/pools/multi/{pools}` | Demo | 7-day survival, batched | 7d |
| – | `/key` | Pro | Credits left (`npm run health`) | on demand |

Not used: `holders_chart` and hourly OHLCV drawdown (planned earlier; the minute candles proved more useful).

**Budget:** ~150–180 sampled launches a day × (3 trade captures + ~6 measurement calls) + discovery ≈ 2–3k calls a day.

Response shapes were pinned with `npm run probe` before writing the parsers. Fields CoinGecko does not return are not invented; the methodology says what is missing.

---

## 7. Other services
| Service | Use |
|---|---|
| Solana RPC (public mainnet endpoint on the live site) | Memo commit of each report hash |
| Memo program `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` | `splitbit report <date> sha256:<hash>` |
| X web intent | One-click posting, no paid X API |
| Turso (optional) | Online copy of the published data for the deployed site |

---

## 8. Internal REST API
Base `/api/v1`, all GET and public. Report and league responses are cacheable; the stand endpoint and stand card are rate limited.

| Endpoint | Returns |
|---|---|
| `/reports?limit=30` | Report list (date, cohort, tokens, headline, commit tx) |
| `/reports/latest`, `/reports/:date` | Full report (shape in `packages/shared`): coverage (seen, sampled, measured, wallets, insufficient), totals, roles, launchpads, topTokens, concentration, insights, headline, thread, commit `{hash, tx, cluster}` |
| `/launchpads?window=7d\|30d` | League: fairness, trend, tokens, insider share, retail underwater |
| `/launchpads/:id?days=30` | Daily history of one launchpad |
| `/tokens/:mint/breakdown` | 24h profit summary and role shares across all measured wallets, net PnL by role, up to 30 wallets (role, confidence, first-buy seconds, PnL), sources (endpoint + fetch time) |
| `/wallets/:address/stand?days=7..30` | Items per token + summary (role, PnL or null when not reported, percentile vs retail, entry percentile, text) |
| `/wallets/examples` | A sniper, a retail winner and a retail loser from the latest report, to try "Where do I stand?" with |
| `/og/:date.png`, `/og/latest.png`, `/og/stand/:wallet.png` | Share cards |
| `/methodology`, `/status`, `/health`, `/health/ready` | Methodology, job status (+ `dataSyncedAt`), health |

Only derived fields are returned, never raw API responses, and there is no bulk export.

---

## 9. Database & jobs
| Table | Purpose |
|---|---|
| `launches` | Every launch seen: pool, dex, launchpad, created/discovered, sampled + sampled_at, stage (`seen → early → wait24h → measured24h → done \| excluded`), due_at, launch pool and launch time |
| `early_trades` | Captured first trades (local only) |
| `measurements` | 24h and 7d snapshots: reserve, price, survived, derived info excerpt, sources |
| `wallet_roles` | Role, confidence, realized/unrealized PnL, entry seconds, label |
| `smart_wallets` | Wallets with 3+ wins in 14 days |
| `reports`, `launchpad_daily` | Published reports and daily scores |
| `job_runs`, `sync_state` | Job history; sync watermark |

| Job | Schedule (UTC) | Work |
|---|---|---|
| watcher | `*/2 * * * *` | Discover and sample launches |
| earlyTrades | every minute | Due trade captures |
| measure24h | `*/5 * * * *` | Launches past 24h → measure, trace, classify |
| measure7d | `17 * * * *` | 7-day survival |
| smartWallets | `30 0 * * *` | Recompute smart wallets |
| dailyReport | `0 * * * *` | Report for cohort D−2 once fully measured (latest 08:00 UTC) + launchpad scores; final once published |
| commitReports | `10,40 * * * *` | Memo commit of new report hashes |
| syncPublic | `*/15 * * * *` | Optional copy to the online database |

---

## 10. Methodology (current version published at `/methodology`)

### 10.1 Wallet roles (per token, first match wins)
1. **Developer:** the creator address CoinGecko reports (token info / launchpad details), when that wallet is among the observed traders or holders. A fallback from the creation transaction was planned but left out: it needs extra RPC and guesses wrong too often.
2. **Sniper:** a captured first buy within **60 s** of launch (confidence 1), or an average buy price inside the price band only available in the first 60 s (confidence 0.7): from the window's lowest trade to its highest, capped by every lower price in the first 24h (launch-pool minute candles for hour 1, hourly candles of the launch and current pools, and the 24h price). After a rug no band exists, so only captured snipers count; an average buy price of 0 never counts.
3. **Smart money:** a CoinGecko trader/fund address label, or a wallet in `smart_wallets`: $10+ of PnL in each of 3+ cohort tokens over 14 days (confidence 0.8).
4. **Retail:** every other observed wallet (top traders, top holders, early buyers).

Pools, LP accounts, program accounts and dust wallets (|realized| + |unrealized| < $1 and bought < $1: bots that buy cents of every new token) are excluded.

### 10.2 Profit
- Per wallet: `pnl = realized + unrealized` at the 24h mark. Per token, positive unrealized PnL is scaled down so its total is at most the pool's liquidity at 24h.
- **Profit = positive realized PnL** ("who got paid": money cashed out). Unrealized gains are paper value; on a bonding curve CoinGecko's liquidity and price include unsold supply, so a developer holding a token nobody bought can show a large paper "profit".
- Role profit share = Σ profit of the role ÷ Σ profit of all roles. Losses = Σ negative pnl (realized + unrealized).
- Methodology v2 (8 Dec 2026) introduced the rules above after the first real report (paper gains of $85M on a $2k pool). That report was corrected from the stored 24h values (`npm run recheck -w @splitbit/app`) before any report was committed; `/methodology` lists the change.
- Retail underwater = retail wallets with `pnl < 0` ÷ retail wallets with a known pnl.
- Coverage: CoinGecko returns top traders/holders, so large wallets are over-represented. Every report shows the wallets observed, and the UI says "observed retail".

### 10.3 Launchpad Fairness Score (0–100)
```
Fairness = 100 × [ 0.5 × (1 − insiderShare) + 0.3 × (1 − retailUnderwater24h) + 0.2 × survival24h ]
insiderShare = profit share of developer + sniper
survival24h = reserve ≥ max($1,000, 25% of reserve at discovery) AND volume in hours 18–24 after launch ≥ $1,000
```
- Computed daily per launchpad. Launchpads with fewer than 5 tokens are flagged (*) and left out of the insights; a day with fewer than 10 measured tokens is marked insufficient.
- The league uses token-weighted means over 7 or 30 days.

### 10.4 Sampling and launch tracing
- Up to `COHORT_SAMPLE_SIZE` (150) liquid launches (≥ $5k at discovery) a day, stratified: each UTC hour has 150/24 slots, one launchpad may take at most 60% of an hour, and every launchpad is guaranteed its first launch of each hour (up to 20 a day) even when the hour is full. Small launchpads are therefore over-represented: overall numbers describe the sample, and the league is the like-for-like comparison. This replaces the planned proportional sampling, which never sampled the small launchpads.
- A launch counts only on its launchpad's venue: pump.fun curve or PumpSwap (`…pump` mints), PumpSwap for new non-pump tokens ("PumpSwap (direct)"), Meteora DBC (and Bags `…BAGS`), LaunchLab, Bonk, Moonshot. Pools on other DEXes are usually new pairs of old tokens.
- At measurement each launch is traced to its first pool: pump.fun tokens to the bonding curve (PDA `["bonding-curve", mint]`), others to their earliest pool. That pool names the launchpad and sets the launch time; a token whose first pool is more than an hour older is excluded.
- Unsampled launches count only in "launches seen".

---

## 11. Frontend pages
| Route | Content |
|---|---|
| `/` and `/r/:date` | Headline, profit split by role (stacked bar + table view), profit concentration, key numbers, "What this means", launchpad table, most lopsided launches, share bar, report hash and Memo tx |
| `/archive` | All reports |
| `/launchpads` | League (7d / 30d) with sparklines; `/launchpads/:id` daily history |
| `/t/:mint` | Net PnL by role, biggest wallets, first-buy seconds, sources |
| `/stand` | Connect wallet or paste one → summary, per-token list, "Share my result" |
| `/methodology` | Definitions, parameters, formulas, limitations |
| `/embed/:chart` | Minimal iframe charts with attribution |

Design: editorial "data newspaper" look, validated role palette (developer purple, sniper red, smart money blue, retail green; grey failed the contrast and colour-blindness checks), separate dark-mode palette, table alternatives for charts.

---

## 12. Solana integration
- The subject is Solana onchain activity: launches, pools and wallets, via CoinGecko onchain endpoints, with pump.fun launches traced to their bonding-curve PDA.
- Wallets: connect any Wallet Standard wallet (read-only) in "Where do I stand?".
- Programs: each report hash is committed with the Memo program; `/r/:date` links the transaction.

---

## 13. `.env.example`
See the file in the repository root. Main keys: `COINGECKO_API_KEY`, `COINGECKO_PLAN`, `JOBS_ENABLED`, `COHORT_SAMPLE_SIZE=150`, `MIN_RESERVE_USD=5000`, `SNIPER_WINDOW_SEC=60`, `DATABASE_URL`, `PUBLIC_URL`, `SOLANA_CLUSTER=mainnet`, `MEMO_SECRET_KEY`, `SYNC_DATABASE_URL`.

---

## 14. Accuracy & compliance
- **No fabricated data:** reports come only from collected data. No backfill, no synthetic history. The dry-run preview database is never used for screenshots or claims.
- **No resale, no raw exports:** aggregates and derived fields only.
- Methodology is versioned; changes apply forward and are disclosed.
- Attribution ("Powered by CoinGecko API", "On-chain data provided by GeckoTerminal") close to each data set, on cards and embeds; no partnership claims.
- The CoinGecko key stays on the collector machine; it is never committed or deployed.

---

## 15. Testing and deploy
**Tests** (`npm test`, no key needed): collection and sampling (`collect`, `quota`), measurement, launch tracing and classification (`measure`), report aggregation, thread numbers taken from the report, Memo commit (`report`), API, share cards and stand (`app`), sync (`sync`), core client (`core`).

**Deploy:** see `docs/DEPLOY.md`.

---

## 16. Risks
| Risk | Mitigation |
|---|---|
| Short history | Collector started 7 Dec 2026; one report every day since 8 Dec, and it keeps running on the VPS |
| Top-N coverage bias | Disclosed; "observed retail"; wallets observed on every report |
| Small launchpads unsampled | Per-launchpad floor in the sampler |
| Mislabelled launches | Venue rules + launch tracing at measurement |
| Collector host down | systemd restarts it; `npm run health` shows gaps |

