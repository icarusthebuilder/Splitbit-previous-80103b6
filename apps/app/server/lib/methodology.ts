import type { Methodology } from '@splitbit/shared'
import type { Env } from './env.ts'

export const METHODOLOGY_VERSION = 3

export const LAUNCHPAD_NAMES: Record<string, string> = {
  'pump-fun': 'pump.fun',
  pumpswap: 'PumpSwap (direct)',
  'raydium-launchlab': 'LaunchLab',
  bonk: 'Bonk',
  moonshot: 'Moonshot',
  'meteora-dbc': 'Meteora DBC',
  bags: 'Bags',
}

export const launchpadName = (id: string) => LAUNCHPAD_NAMES[id] ?? id
/** The name for running text, without brackets: "PumpSwap direct". */
export const plainLaunchpadName = (id: string) => launchpadName(id).replace(/ \((.+)\)$/, ' $1')

/** The published methodology (served at /methodology). Changes bump the version and apply forward only. */
export function methodology(cfg: Pick<Env, 'COHORT_SAMPLE_SIZE' | 'MIN_RESERVE_USD' | 'SNIPER_WINDOW_SEC'>): Methodology {
  return {
    version: METHODOLOGY_VERSION,
    parameters: {
      cohortSampleSize: cfg.COHORT_SAMPLE_SIZE,
      minReserveUsd: cfg.MIN_RESERVE_USD,
      sniperWindowSec: cfg.SNIPER_WINDOW_SEC,
      measurementHorizon: '24h (+7d refresh)',
      smartMoneyMinWins: 3,
      smartMoneyMinWinUsd: 10,
      dustUsd: 1,
      smartMoneyWindowDays: 14,
    },
    roles: [
      { role: 'developer', definition: "The token creator's wallet, from CoinGecko token info / launchpad details when available." },
      { role: 'sniper', definition: 'A wallet whose first buy came within the sniper window after the token launched (its first pool was created): a captured buy, or an average buy price only available inside the window.' },
      { role: 'smart_money', definition: 'A wallet with a trader/fund address label from CoinGecko, or with at least $10 of PnL in each of at least 3 cohort tokens in the last 14 days.' },
      { role: 'retail', definition: 'Every other observed wallet. Exchanges, pools, program accounts and dust wallets (under $1 at stake) are excluded.' },
    ],
    formulas: [
      { name: 'Wallet PnL', formula: 'realized + unrealized PnL reported by CoinGecko at the 24h mark; per token, unrealized gains are capped at the pool liquidity' },
      { name: 'Profit (who got paid)', formula: 'positive realized PnL: money actually taken out. Unrealized gains are paper value and are not counted as paid' },
      { name: 'Unrealized cap', formula: 'if the positive unrealized PnL of a token’s wallets exceeds its pool liquidity at 24h, each positive unrealized PnL × liquidity / total positive unrealized PnL' },
      { name: 'Role profit share', formula: 'profit (positive realized PnL) of the role / profit of all roles' },
      { name: 'Losses', formula: 'sum of negative wallet PnL (realized + unrealized): a bag that dumped is a loss whether sold or not' },
      { name: 'Retail underwater', formula: 'retail wallets with PnL < 0 / retail wallets with known PnL' },
      { name: 'Typical launch', formula: 'median, over launches with at least $100 cashed out, of each launch’s insider share (developer + sniper profit / that launch’s profit)' },
      { name: 'Profit concentration', formula: 'profit of the launches with the most profit / all profit; when one or two launches made at least half of it, the headline names that and the typical launch instead of the pooled share' },
      { name: 'Launchpad Fairness Score', formula: '100 × [0.5 × (1 − insider share) + 0.3 × (1 − retail underwater 24h) + 0.2 × survival 24h], insider = developer + sniper' },
    ],
    limitations: [
      'CoinGecko returns the top traders and top holders of each token, so large wallets are over-represented; we say "observed retail" and publish how many wallets were observed.',
      'Launches are sampled among pools above the minimum liquidity, stratified by hour and launchpad: each hour has a quota, one launchpad may take at most 60% of it, and every launchpad gets its first liquid launch of each hour (up to 20 a day) even when the hour is full. Smaller launchpads are therefore over-represented: overall numbers describe the sample, and the launchpad league is the like-for-like comparison. Unsampled launches count only in totals.',
      'A day with fewer than 10 measured tokens is marked as insufficient data. A launchpad with fewer than 5 is flagged (*) in the league and left out of the insights.',
      'Only launches count: tokens on a launchpad venue (pump.fun, Bonk/LaunchLab, Meteora DBC, Bags, Moonshot) and new tokens whose first pool is a PumpSwap pool without the pump.fun bonding curve ("PumpSwap (direct)"). Launchpads are named by mint suffix (…pump, …bonk, …BAGS) and DEX. New pools on other DEXes are often new pairs for old tokens and are ignored.',
      'At measurement each launch is traced to its first pool: a pump.fun token to its bonding curve, any other token to its earliest pool (token pools endpoint). That pool names the launchpad and gives the launch time. A token whose first pool is more than an hour older than the sampled pool is excluded as a later pair, not a launch.',
      'Snipers are found two ways: a captured buy within the sniper window (confidence 1), or an average buy price inside the window’s price range and below every price traded later in the first 24h, so only available inside the window (confidence 0.7). After a rug, later prices fall below every window price and no price proves an early buy: such tokens count only captured snipers. An average buy price of 0 (tokens received, not bought) never counts.',
      'Profit is what wallets cashed out (positive realized PnL). On a bonding curve CoinGecko values unsold supply at the last trade, so a developer holding most of a token nobody bought can show a large unrealized "profit" that could never be sold.',
      'Bots that buy cents of nearly every new token show up among top holders. Wallets with under $1 at stake are dust and are not counted.',
      'CoinGecko marks unrealized PnL at the last traded price. On an almost empty pool that can show millions of dollars of "profit" that could never be sold, so unrealized gains are capped at the liquidity they could be sold into (an upper bound). Realized PnL and losses are not changed.',
      'Profit is very concentrated: on a typical day one or two launches can make most of the profit, so pooled shares (role split, insiders’ share, Fairness Score) mostly describe those launches. Each report shows the top launches’ share and the typical-launch median next to the pooled numbers. The Fairness Score still uses the pooled share; the league shows how many tokens each score rests on.',
      'Survival: at least $1,000 of liquidity and a quarter of the liquidity at discovery, in the pool the token trades in now, and still traded: at least $1,000 of volume in hours 18–24 after launch (at 7 days: in the last 24 hours). On a bonding curve the reported liquidity follows the price, so a token nobody trades keeps its "liquidity"; the volume test is what tells it apart.',
      'The developer is counted only when CoinGecko reports the creator address and that wallet appears among the top traders or holders.',
      'A report is final once published (its SHA-256 is committed on Solana when a memo wallet is funded). It waits until every sampled launch of the cohort is measured, at the latest 08:00 UTC two days after the cohort day.',
    ],
    changes: [
      {
        version: 3,
        date: '2026-12-09',
        summary:
          'Survival also needs trading: at least $1,000 of volume in hours 18–24 after launch. Under v2, 92 of the 348 launches measured so far counted as survived, among them 33 of 34 pump.fun tokens still on the bonding curve in the 2026-12-07 cohort, which lifted pump.fun to the top of the league. Most had no trade after their first hour; 2 pass the v3 rule. When either cohort’s profit came mostly from one or two launches, the change from the previous report compares typical launches instead of pooled shares. Both reports so far (2026-12-08 and 2026-12-09) were regenerated under v3 before either was committed.',
      },
      {
        version: 2,
        date: '2026-12-08',
        summary:
          'Profit is cashed-out (realized) PnL; unrealized gains capped at pool liquidity; the sniper price test uses the window’s price range and every price in the first 24h; dust wallets (under $1) excluded; smart money needs $10+ wins; same-second first pools resolve to the launchpad venue; published reports are final. The 2026-12-08 report (cohort 2026-12-06) was measured under v1 and corrected under v2 with the stored 24h values, before any report was committed. The same day, reports started to show how concentrated the profit was (the top launches’ share and the typical-launch median), after the first report’s 70% insider share turned out to come almost entirely from two launches.',
      },
      { version: 1, date: '2026-12-05', summary: 'First published methodology.' },
    ],
  }
}
