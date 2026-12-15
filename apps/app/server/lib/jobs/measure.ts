import { normalizePool, num, pumpFunBondingCurve, type Sourced } from '@splitbit/core'
import { and, asc, eq, gte, lte } from 'drizzle-orm'
import type { Deps } from '../deps.ts'
import { capUnrealized, classifyWallets, pnl } from '../pipeline/classify.ts'
import { detectLaunchpad, isLaunchpad, isLaunchVenue } from '../pipeline/launchpad.ts'
import { type PriceBand, hourlyLowsAfterFirstHour, parseCandles, parseHolders, parseInfo, parseTraders, sniperPriceBand } from '../pipeline/measure.ts'
import { lateVolumeUsd, survived } from '../pipeline/survival.ts'
import type { Job } from './types.ts'

const HOUR = 3_600_000
/** Top traders/holders are often empty for a few hours; one retry at 30h, then the launch is excluded. */
export const RETRY_AT_MS = 30 * HOUR
export const MEASURE_7D_MS = 7 * 24 * HOUR
const BATCH = 15
/** A token whose first pool is older than this before the sampled pool was not launched there. */
export const OLD_TOKEN_MS = HOUR

/** Tie-break for pools created in the same second: a launchpad venue first, PumpSwap next, any other DEX last. */
const venueRank = (dex?: string) => {
  const lp = detectLaunchpad(dex, '')
  return !isLaunchpad(lp) ? 2 : lp === 'pumpswap' ? 1 : 0
}

/** The token's earliest pool from a token pools response. */
export function earliestPool(body: any): { pool: string; dex?: string; createdAt: string } | null {
  const pools = ((body?.data ?? []) as any[]).map(normalizePool).filter((p) => p.address && p.createdAt && Number.isFinite(Date.parse(p.createdAt!)))
  pools.sort((a, b) => Date.parse(a.createdAt!) - Date.parse(b.createdAt!) || venueRank(a.dex) - venueRank(b.dex))
  const first = pools[0]
  return first ? { pool: first.address, dex: first.dex, createdAt: first.createdAt! } : null
}

type Launch = typeof import('../db/schema.ts').launches.$inferSelect

const source = (s: Sourced<unknown> | null) => (s ? { endpoint: s.endpoint, fetchedAt: s.fetchedAt } : null)

/** Measures one launch at its 24h mark. Returns 'measured', 'retry' or 'excluded'. */
export async function measureLaunch(deps: Deps, launch: Launch, now: Date): Promise<'measured' | 'retry' | 'excluded'> {
  const cg = deps.coingecko!
  const { db, t } = deps.database
  const created = Date.parse(launch.createdAt)

  const [infoRes, tradersRes, holdersRes] = await Promise.all([cg.tokenInfo(launch.mint), cg.topTraders(launch.mint), cg.topHolders(launch.mint)])
  const info = parseInfo(infoRes?.data)
  const traders = parseTraders(tradersRes?.data)
  const holders = parseHolders(holdersRes?.data)

  if (!traders.length && !holders.length) {
    if (now.getTime() < created + RETRY_AT_MS) {
      await db.update(t.launches).set({ dueAt: new Date(created + RETRY_AT_MS).toISOString() }).where(eq(t.launches.mint, launch.mint))
      return 'retry'
    }
    await db.update(t.launches).set({ stage: 'excluded', dueAt: null }).where(eq(t.launches.mint, launch.mint))
    return 'excluded'
  }

  // The launch pool: for pump.fun tokens found after graduation, the bonding curve is the real launch.
  let launchPool = launch.pool
  let launchedAt = launch.createdAt
  let curveRes: Sourced<unknown> | null = null
  let launchpad = launch.launchpad
  let poolsRes: Sourced<unknown> | null = null
  if (launch.launchpad !== 'pump-fun') {
    // Other launchpads: the token's earliest pool is its launch. A much older first pool means the
    // sampled pool was a later pair of an existing token, not a launch.
    poolsRes = await cg.tokenPools(launch.mint)
    const first = earliestPool(poolsRes?.data)
    if (first && Date.parse(first.createdAt) < created - OLD_TOKEN_MS) {
      await db.update(t.launches).set({ stage: 'excluded', dueAt: null }).where(eq(t.launches.mint, launch.mint))
      return 'excluded'
    }
    if (first && first.pool !== launch.pool && Date.parse(first.createdAt) <= created) {
      launchPool = first.pool
      launchedAt = new Date(first.createdAt).toISOString()
      // The first pool's venue names the launchpad; the mint suffix only when it fits that venue.
      const bySuffix = detectLaunchpad(first.dex, launch.mint)
      const origin = isLaunchVenue(bySuffix, first.dex) ? bySuffix : detectLaunchpad(first.dex, '')
      if (isLaunchpad(origin)) launchpad = origin
    }
  } else if (launch.dex !== 'pump-fun') {
    const curve = await pumpFunBondingCurve(launch.mint)
    curveRes = await cg.pool(curve)
    const curveCreated = (curveRes?.data as any)?.data?.attributes?.pool_created_at
    if (curveCreated && Date.parse(curveCreated) <= created) {
      launchPool = curve
      launchedAt = new Date(curveCreated).toISOString()
    }
  }
  const launchedSec = Math.floor(Date.parse(launchedAt) / 1000)

  // Liquidity now: the pool the token migrated to, else the sampled pool.
  const statePool = info.migratedPool ?? launch.pool
  const stateRes = await cg.pool(statePool)
  const stateAttrs = (stateRes?.data as any)?.data?.attributes ?? {}
  const reserveUsd = num(stateAttrs.reserve_in_usd)
  const priceUsd = num(stateAttrs.base_token_price_usd)

  // Price-based sniper test: first-hour minute candles of the launch pool, then every lower price
  // in the first 24h (hourly candles of the launch and state pools, and the price now).
  const { band, lateVolumeUsd: lateVolume, sources: priceSources } = await sniperBandFor(deps, { launchPool, statePool, launchedSec, priceUsd })

  const early = await db
    .select({ wallet: t.earlyTrades.wallet, at: t.earlyTrades.at })
    .from(t.earlyTrades)
    .where(and(eq(t.earlyTrades.mint, launch.mint), eq(t.earlyTrades.kind, 'buy')))
  const firstBuySec = new Map<string, number>()
  for (const e of early) {
    const sec = Math.round((Date.parse(e.at) - Date.parse(launchedAt)) / 1000)
    if (sec >= 0 && sec < (firstBuySec.get(e.wallet) ?? Infinity)) firstBuySec.set(e.wallet, sec)
  }
  const smart = new Map((await db.select().from(t.smartWallets)).map((s) => [s.wallet, s.label] as const))

  const classified = classifyWallets({
    traders,
    holders,
    developer: info.developer,
    firstBuySec,
    sniperBandUsd: band,
    excluded: new Set([launch.pool, launchPool, statePool, info.migratedPool].filter((x): x is string => !!x)),
    smartWallets: smart,
    sniperWindowSec: deps.cfg.SNIPER_WINDOW_SEC,
  })
  const cap = capUnrealized(classified, reserveUsd)
  const wallets = cap.wallets

  const nowIso = now.toISOString()
  await db.delete(t.walletRoles).where(eq(t.walletRoles.mint, launch.mint))
  if (wallets.length) {
    await db.insert(t.walletRoles).values(
      wallets.map((w) => ({ mint: launch.mint, wallet: w.wallet, role: w.role, confidence: w.confidence, realizedUsd: w.realizedUsd, unrealizedUsd: w.unrealizedUsd, entrySec: w.entrySec, avgBuyUsd: w.avgBuyUsd, label: w.label })),
    )
  }
  const excerpt = { ...info, statePool, launchPool, launchedAt, sniperBandUsd: band, lateVolumeUsd: lateVolume, unrealizedGainRawUsd: cap.rawGainUsd, unrealizedCapFactor: cap.factor, traders: traders.length, holders: holders.length, wallets: wallets.length, withPnl: wallets.filter((w) => pnl(w) !== null).length }
  const sources = [infoRes, tradersRes, holdersRes, poolsRes, curveRes, ...priceSources, stateRes].map(source).filter(Boolean)
  await db
    .insert(t.measurements)
    .values({ mint: launch.mint, horizon: '24h', at: nowIso, reserveUsd, priceUsd, survived: survived(reserveUsd, launch.reserveAtDiscovery, lateVolume), infoJson: JSON.stringify(excerpt), sourcesJson: JSON.stringify(sources) })
    .onConflictDoUpdate({
      target: [t.measurements.mint, t.measurements.horizon],
      set: { at: nowIso, reserveUsd, priceUsd, survived: survived(reserveUsd, launch.reserveAtDiscovery, lateVolume), infoJson: JSON.stringify(excerpt), sourcesJson: JSON.stringify(sources) },
    })
  await db
    .update(t.launches)
    .set({ stage: 'measured24h', dueAt: new Date(created + MEASURE_7D_MS).toISOString(), launchPool, launchedAt, launchpad })
    .where(eq(t.launches.mint, launch.mint))
  return 'measured'
}

/**
 * The sniper price band of a launch (see `sniperPriceBand`): 1 minute-candle call for the
 * first hour, 1–2 hourly-candle calls for the rest of the first 24h. Also returns the state pool's
 * volume in hours 18–24, for the survival rule.
 */
export async function sniperBandFor(
  deps: Deps,
  p: { launchPool: string; statePool: string; launchedSec: number; priceUsd: number | null },
): Promise<{ band: PriceBand | null; lateVolumeUsd: number | null; sources: (Sourced<unknown> | null)[] }> {
  const cg = deps.coingecko!
  const dayEnd = p.launchedSec + 25 * 3600
  const minuteRes = await cg.poolOhlcv(p.launchPool, 'minute', { limit: 61, beforeTimestamp: p.launchedSec + 3600 })
  const hourly = [...new Set([p.launchPool, p.statePool])]
  const hourRes = await Promise.all(hourly.map((pool) => cg.poolOhlcv(pool, 'hour', { limit: 25, beforeTimestamp: dayEnd })))
  const later = hourRes.flatMap((r) => hourlyLowsAfterFirstHour(parseCandles(r?.data), p.launchedSec))
  const stateHourly = hourRes[hourly.indexOf(p.statePool)]
  const lateVolume = stateHourly ? lateVolumeUsd(parseCandles(stateHourly.data), p.launchedSec) : null
  if (p.priceUsd !== null) later.push(p.priceUsd)
  const band = sniperPriceBand(parseCandles(minuteRes?.data), p.launchedSec, deps.cfg.SNIPER_WINDOW_SEC, later)
  return { band, lateVolumeUsd: lateVolume, sources: [minuteRes, ...hourRes] }
}

export async function runMeasure24h(deps: Deps, now = new Date()) {
  if (!deps.coingecko) return { skipped: 'no CoinGecko key' }
  const { db, t } = deps.database
  const due = await db
    .select()
    .from(t.launches)
    .where(and(eq(t.launches.stage, 'wait24h'), lte(t.launches.dueAt, now.toISOString())))
    .orderBy(asc(t.launches.dueAt))
    .limit(BATCH)
  const counts = { due: due.length, measured: 0, retry: 0, excluded: 0, failed: 0 }
  for (const launch of due) {
    try {
      counts[await measureLaunch(deps, launch, now)] += 1
    } catch {
      counts.failed += 1
      const attempts = launch.attempts + 1
      await db
        .update(t.launches)
        .set(attempts >= 3 ? { attempts, stage: 'excluded', dueAt: null } : { attempts, dueAt: new Date(now.getTime() + 15 * 60_000).toISOString() })
        .where(eq(t.launches.mint, launch.mint))
    }
  }
  return counts
}

/** 7-day survival: liquidity of the pool measured at 24h, 30 pools per call. */
export async function runMeasure7d(deps: Deps, now = new Date()) {
  const cg = deps.coingecko
  if (!cg) return { skipped: 'no CoinGecko key' }
  const { db, t } = deps.database
  const due = await db
    .select({ launch: t.launches, m: t.measurements })
    .from(t.launches)
    .innerJoin(t.measurements, and(eq(t.measurements.mint, t.launches.mint), eq(t.measurements.horizon, '24h')))
    .where(and(eq(t.launches.stage, 'measured24h'), lte(t.launches.dueAt, now.toISOString())))
    .limit(90)
  let measured = 0
  for (let i = 0; i < due.length; i += 30) {
    const chunk = due.slice(i, i + 30).map((d) => ({ ...d, statePool: (JSON.parse(d.m.infoJson ?? '{}').statePool as string) ?? d.launch.pool }))
    const res = await cg.poolsMulti([...new Set(chunk.map((c) => c.statePool))])
    const byPool = new Map<string, any>(((res.data as any)?.data ?? []).map((p: any) => [p.attributes?.address, p.attributes]))
    for (const c of chunk) {
      const a = byPool.get(c.statePool)
      const reserveUsd = num(a?.reserve_in_usd)
      const volume24h = num(a?.volume_usd?.h24)
      const values = { mint: c.launch.mint, horizon: '7d', at: now.toISOString(), reserveUsd, priceUsd: num(a?.base_token_price_usd), survived: survived(reserveUsd, c.launch.reserveAtDiscovery, volume24h), sourcesJson: JSON.stringify([source(res)]) }
      await db.insert(t.measurements).values(values).onConflictDoUpdate({ target: [t.measurements.mint, t.measurements.horizon], set: values })
      await db.update(t.launches).set({ stage: 'done', dueAt: null }).where(eq(t.launches.mint, c.launch.mint))
      measured += 1
    }
  }
  return { due: due.length, measured }
}

/** A smart-money win: at least this much PnL in one token. */
export const SMART_MIN_WIN_USD = 10

/** Smart money: at least $10 of PnL in each of at least 3 cohort tokens measured in the last 14 days. */
export async function runSmartWallets(deps: Deps, now = new Date()) {
  const { db, t } = deps.database
  const since = new Date(now.getTime() - 14 * 24 * HOUR).toISOString()
  const recent = await db
    .select({ wallet: t.walletRoles.wallet, mint: t.walletRoles.mint, role: t.walletRoles.role, r: t.walletRoles.realizedUsd, u: t.walletRoles.unrealizedUsd, label: t.walletRoles.label })
    .from(t.walletRoles)
    .innerJoin(t.measurements, and(eq(t.measurements.mint, t.walletRoles.mint), eq(t.measurements.horizon, '24h')))
    .where(gte(t.measurements.at, since))
  const wins = new Map<string, { mints: Set<string>; label: string | null }>()
  for (const w of recent) {
    if (w.role === 'developer' || (w.r ?? 0) + (w.u ?? 0) < SMART_MIN_WIN_USD) continue
    const e = wins.get(w.wallet) ?? { mints: new Set(), label: null }
    e.mints.add(w.mint)
    e.label ??= w.label
    wins.set(w.wallet, e)
  }
  const smart = [...wins].filter(([, e]) => e.mints.size >= 3)
  await db.delete(t.smartWallets)
  const nowIso = now.toISOString()
  for (let i = 0; i < smart.length; i += 200) {
    await db.insert(t.smartWallets).values(smart.slice(i, i + 200).map(([wallet, e]) => ({ wallet, label: e.label, wins14d: e.mints.size, updatedAt: nowIso })))
  }
  return { observed: recent.length, smartWallets: smart.length }
}

export const measure24hJob: Job = {
  name: 'measure24h',
  schedule: '*/5 * * * *',
  ready: true,
  description: 'At each launch’s 24h mark: top traders, top holders, token info, pool state; classify wallets.',
  run: (deps) => runMeasure24h(deps),
}
export const measure7dJob: Job = {
  name: 'measure7d',
  schedule: '17 * * * *',
  ready: true,
  description: 'At the 7d mark: liquidity survival.',
  run: (deps) => runMeasure7d(deps),
}
export const smartWalletsJob: Job = {
  name: 'smartWallets',
  schedule: '30 0 * * *',
  ready: true,
  description: 'Refresh wallets profitable in 3+ cohort tokens over 14 days.',
  run: (deps) => runSmartWallets(deps),
}

