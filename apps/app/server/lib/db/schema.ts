import { index, integer, primaryKey, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'

/**
 * Storage for the daily pipeline:
 *   watcher → launches → early_trades (first buyers) → measurements (24h / 7d)
 *   → wallet_roles (classification) → reports + launchpad_daily (daily aggregate).
 * JSON columns hold derived excerpts only, never raw API dumps.
 */

/** Every launch the watcher saw. `sampled` launches are followed through the whole pipeline. */
export const launches = sqliteTable(
  'launches',
  {
    mint: text('mint').primaryKey(),
    pool: text('pool').notNull(),
    dex: text('dex'),
    launchpad: text('launchpad'),
    symbol: text('symbol'),
    name: text('name'),
    /** ISO time the pool was created (from CoinGecko `pool_created_at`). */
    createdAt: text('created_at').notNull(),
    discoveredAt: text('discovered_at').notNull(),
    /** UTC day of `createdAt`, YYYY-MM-DD: the cohort this launch belongs to. */
    cohortDate: text('cohort_date').notNull(),
    reserveAtDiscovery: real('reserve_at_discovery'),
    /** Which discovery feed found it: megafilter (liquid pools, sampled) or new_pools (counted only). */
    source: text('source').notNull().default('new_pools'),
    sampled: integer('sampled', { mode: 'boolean' }).notNull().default(false),
    /** When the launch entered the sample (the hourly quota counts this). */
    sampledAt: text('sampled_at'),
    /**
     * Pipeline stage of a sampled launch: early (first-trade captures pending) → wait24h →
     * measured24h → done. Launches that are only counted stay `seen`.
     */
    stage: text('stage').notNull().default('seen'),
    /** When the next step for this launch is due (ISO). */
    dueAt: text('due_at'),
    earlyCaptures: integer('early_captures').notNull().default(0),
    /** Earliest pool of the token (e.g. the pump.fun bonding curve) and its creation time, found at measurement. */
    launchPool: text('launch_pool'),
    launchedAt: text('launched_at'),
    attempts: integer('attempts').notNull().default(0),
  },
  (t) => [index('launches_cohort').on(t.cohortDate), index('launches_stage_due').on(t.stage, t.dueAt)],
)

/** Trades captured in the first minutes after launch (the trades endpoint only keeps the latest 300). */
export const earlyTrades = sqliteTable(
  'early_trades',
  {
    tx: text('tx').notNull(),
    mint: text('mint').notNull(),
    pool: text('pool').notNull(),
    wallet: text('wallet').notNull(),
    kind: text('kind').notNull(),
    volumeUsd: real('volume_usd'),
    priceUsd: real('price_usd'),
    at: text('at').notNull(),
    secAfterLaunch: integer('sec_after_launch'),
  },
  (t) => [primaryKey({ columns: [t.tx, t.wallet, t.kind] }), index('early_trades_mint').on(t.mint)],
)

/** Snapshot of a sampled launch at its 24h or 7d mark. */
export const measurements = sqliteTable(
  'measurements',
  {
    mint: text('mint').notNull(),
    horizon: text('horizon').notNull(),
    at: text('at').notNull(),
    reserveUsd: real('reserve_usd'),
    priceUsd: real('price_usd'),
    survived: integer('survived', { mode: 'boolean' }),
    /** Derived fields from token info (dev holding, gt_score, launchpad). */
    infoJson: text('info_json'),
    /** Endpoints + fetch times used, for citations. */
    sourcesJson: text('sources_json'),
  },
  (t) => [primaryKey({ columns: [t.mint, t.horizon] })],
)

/** One role per wallet per token, with the PnL CoinGecko reported at the 24h mark. */
export const walletRoles = sqliteTable(
  'wallet_roles',
  {
    mint: text('mint').notNull(),
    wallet: text('wallet').notNull(),
    role: text('role').notNull(),
    confidence: real('confidence').notNull(),
    realizedUsd: real('realized_usd'),
    unrealizedUsd: real('unrealized_usd'),
    entrySec: integer('entry_sec'),
    /** CoinGecko average buy price (USD) at the 24h mark: the input of the price-based sniper test. */
    avgBuyUsd: real('avg_buy_usd'),
    label: text('label'),
  },
  (t) => [primaryKey({ columns: [t.mint, t.wallet] }), index('wallet_roles_wallet').on(t.wallet)],
)

/** Wallets that were profitable across several cohort tokens recently ("smart money"). */
export const smartWallets = sqliteTable('smart_wallets', {
  wallet: text('wallet').primaryKey(),
  label: text('label'),
  wins14d: integer('wins_14d').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
})

/** The published daily report (full JSON as served by /reports/:date). */
export const reports = sqliteTable('reports', {
  date: text('date').primaryKey(),
  cohortDate: text('cohort_date').notNull(),
  tokens: integer('tokens').notNull(),
  headline: text('headline').notNull(),
  json: text('json').notNull(),
  hash: text('hash').notNull(),
  commitTx: text('commit_tx'),
  generatedAt: text('generated_at').notNull(),
})

export const launchpadDaily = sqliteTable(
  'launchpad_daily',
  {
    date: text('date').notNull(),
    launchpad: text('launchpad').notNull(),
    tokens: integer('tokens').notNull(),
    fairness: real('fairness').notNull(),
    insiderShare: real('insider_share').notNull(),
    retailUnderwater: real('retail_underwater').notNull(),
    survival: real('survival').notNull(),
  },
  (t) => [primaryKey({ columns: [t.date, t.launchpad] })],
)

/** One row per job run, for /status and debugging. */
export const jobRuns = sqliteTable(
  'job_runs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    job: text('job').notNull(),
    startedAt: text('started_at').notNull(),
    finishedAt: text('finished_at'),
    ok: integer('ok', { mode: 'boolean' }),
    error: text('error'),
    statsJson: text('stats_json'),
  },
  (t) => [index('job_runs_job').on(t.job, t.startedAt)],
)

/** Progress of the sync to the online database (watermarks), kept in the local database only. */
export const syncState = sqliteTable('sync_state', {
  name: text('name').primaryKey(),
  value: text('value').notNull(),
})
