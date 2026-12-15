/**
 * Response shapes of the Splitbit API (`/api/v1`). Shared by the API (which produces them)
 * and the web app (which renders them), so both sides change together.
 */

export type Role = 'developer' | 'sniper' | 'smart_money' | 'retail'
export const ROLES: readonly Role[] = ['developer', 'sniper', 'smart_money', 'retail']

export interface ApiError {
  error: string
  code: string
}

export interface Paged<T> {
  items: T[]
}

// ---- Reports ----

export interface ReportSummary {
  date: string
  cohortDate: string
  tokens: number
  headline: string
  commitTx: string | null
}

export interface RoleShare {
  role: Role
  wallets: number
  profitSharePct: number
  medianPnlUsd: number
  /** Only for retail. */
  underwater24hPct?: number
}

export interface LaunchpadDay {
  id: string
  tokens: number
  fairness: number
  insiderSharePct: number
  retailUnderwaterPct: number
  survival24hPct: number
}

export interface TokenHighlight {
  mint: string
  symbol: string
  launchpad: string
  insiderSharePct: number
  retailUnderwaterPct: number
}

export interface Concentration {
  /** The launches with the most profit cashed out (up to 3), biggest first. */
  topTokens: { mint: string; symbol: string; profitSharePct: number; insiderSharePct: number }[]
  /** Median, over launches with at least `minProfitUsd` cashed out, of each launch's insider share. */
  medianInsiderSharePct: number
  launchesWithProfit: number
  minProfitUsd: number
}

/** "What this means": plain-language insights derived only from numbers in the report. */
export interface Insight {
  kind: 'change' | 'launchpad' | 'lesson'
  text: string
}

export interface Report {
  date: string
  cohortDate: string
  methodologyVersion: number
  coverage: {
    launchesSeen: number
    sampled: number
    /** Sampled tokens with a 24h measurement (the denominator of every number in the report). */
    measured: number
    walletsObserved: number
    /** Fewer than 10 measured tokens: numbers are shown but flagged. */
    insufficient: boolean
  }
  totals: { profitUsd: number; lossUsd: number; survival24hPct: number }
  roles: RoleShare[]
  launchpads: LaunchpadDay[]
  topTokens: TokenHighlight[]
  /**
   * How concentrated the profit was: a few big launches can dominate the pooled shares above.
   * Absent in reports generated before 8 Dec 2026 18:00 UTC.
   */
  concentration?: Concentration
  insights: Insight[]
  headline: string
  thread: string[]
  /** SHA-256 of the report (without `commit`); `tx` is its Memo transaction on `cluster`. */
  commit: { hash: string; tx: string | null; cluster?: 'devnet' | 'mainnet' }
  generatedAt: string
}

// ---- Launchpads ----

export interface LaunchpadRow {
  id: string
  name: string
  fairness7d: number
  trend: number[]
  tokens7d: number
  insiderSharePct: number
  retailUnderwaterPct: number
}

export interface LaunchpadHistory {
  id: string
  name: string
  days: (LaunchpadDay & { date: string })[]
}

// ---- Tokens ----

export interface TokenBreakdown {
  summary?: {
    profitUsd: number | null
    insiderSharePct: number | null
    wallets: number
    roles: RoleShare[]
  }
  mint: string
  symbol: string | null
  launchpad: string | null
  launchedAt: string
  roles: { role: Role; wallets: number; pnlUsd: number }[]
  wallets: { address: string; role: Role; confidence: number; entrySecAfterLaunch: number | null; pnlUsd: number | null }[]
  sources: { endpoint: string; fetchedAt: string }[]
}

// ---- Where do I stand? ----

export interface StandResult {
  address: string
  tokensFound: number
  note?: string
  summary?: {
    role: Role
    /** Null when CoinGecko reported no PnL for this wallet in any of these launches. */
    pnlUsd: number | null
    pnlPercentileInRetail: number | null
    avgEntryPercentile: number | null
    text: string
  }
  items: { mint: string; symbol: string | null; date: string; role: Role; entrySecAfterLaunch: number | null; pnlUsd: number | null }[]
}

/** A wallet from the latest report to try "Where do I stand?" with. */
export interface StandExample {
  address: string
  role: Role
  label: string
  pnlUsd: number
}

// ---- Status & methodology ----

export interface JobStatus {
  name: string
  enabled: boolean
  schedule: string
  lastRunAt: string | null
  lastOk: boolean | null
  lastError: string | null
}

export interface Status {
  ok: boolean
  version: string
  plan: 'pro' | 'demo'
  jobs: JobStatus[]
  launchesToday: number
  launchesTotal: number
  reports: number
  coingeckoCallsThisProcess: number
  /** Deployed site only: when the collector last synced data into this database. */
  dataSyncedAt: string | null
}

export interface Methodology {
  version: number
  parameters: Record<string, number | string>
  roles: { role: Role; definition: string }[]
  formulas: { name: string; formula: string }[]
  limitations: string[]
  /** Every methodology change, newest first. */
  changes: { version: number; date: string; summary: string }[]
}

export function tokenWeightedMean<T extends { tokens: number }>(
  days: readonly T[],
  metric: (day: T) => number,
): number {
  const tokens = days.reduce((total, day) => total + day.tokens, 0)
  if (!tokens) return 0
  return days.reduce((total, day) => total + metric(day) * day.tokens, 0) / tokens
}
