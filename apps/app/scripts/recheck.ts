/**
 * One-off correction of launches measured under methodology v1 (see the v2 entry of /methodology).
 * Stop the collector first, and back up the database.
 *   npm run recheck -w @splitbit/app -- [reportDate...]
 *   npm run recheck -w @splitbit/app -- --reports-only [reportDate...]   (no corrections, no API calls:
 *     only regenerates uncommitted reports, e.g. after PUBLIC_URL changes the link in the X thread)
 *   npm run recheck -w @splitbit/app -- --survival [reportDate...]   (methodology v3: only the survival
 *     rule. Re-fetches the state pool's hourly candles of each measured launch that has no stored
 *     late volume yet, about 1 call per launch, then recomputes 24h survival and regenerates reports)
 *
 * For each measured launch, with its stored 24h values (PnL is never re-fetched):
 *  1. caps positive unrealized PnL at the stored 24h pool liquidity (no API call);
 *  2. re-traces the first pool with the same-second tie-break, relabelling the launchpad;
 *  3. recomputes the sniper price band over the first 24h and re-applies the role rules to the
 *     stored wallets, using CoinGecko's average buy prices (top traders / holders).
 * Then refreshes smart wallets and regenerates the given uncommitted reports (default: every
 * uncommitted report). About 5–6 CoinGecko calls per launch.
 */
import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import type { Role } from '@splitbit/shared'
import { createDatabase } from '../server/lib/db/index.ts'
import { buildDeps } from '../server/lib/deps.ts'
import { loadEnv } from '../server/lib/env.ts'
import { earliestPool, OLD_TOKEN_MS, runSmartWallets, sniperBandFor } from '../server/lib/jobs/measure.ts'
import { runDailyReport } from '../server/lib/jobs/report.ts'
import { assignRole, capUnrealized, isDust } from '../server/lib/pipeline/classify.ts'
import { detectLaunchpad, isLaunchpad, isLaunchVenue } from '../server/lib/pipeline/launchpad.ts'
import { parseCandles, parseHolders, parseTraders } from '../server/lib/pipeline/measure.ts'
import { lateVolumeUsd, survived } from '../server/lib/pipeline/survival.ts'

const cfg = loadEnv({ ...process.env, JOBS_ENABLED: 'false' })
const database = createDatabase(cfg.DATABASE_URL)
await database.migrate()
const deps = buildDeps(cfg, database)
if (!deps.coingecko) throw new Error('COINGECKO_API_KEY is not set')
const cg = deps.coingecko
const { db, t } = database

const reportsOnly = process.argv.includes('--reports-only')
const survivalOnly = process.argv.includes('--survival')

// Methodology v3: survival also needs $1,000+ traded in hours 18–24 after launch.
if (survivalOnly) {
  const rows = await db
    .select({ launch: t.launches, m: t.measurements })
    .from(t.launches)
    .innerJoin(t.measurements, and(eq(t.measurements.mint, t.launches.mint), eq(t.measurements.horizon, '24h')))
    .where(inArray(t.launches.stage, ['measured24h', 'done']))
  const counts = { launches: rows.length, fetched: 0, noCandles: 0, survivedBefore: 0, survivedAfter: 0 }
  for (const { launch, m } of rows) {
    const info = JSON.parse(m.infoJson ?? '{}')
    if (typeof info.lateVolumeUsd !== 'number') {
      const statePool: string = info.statePool ?? launch.pool
      const launchedSec = Math.floor(Date.parse(info.launchedAt ?? launch.launchedAt ?? launch.createdAt) / 1000)
      const res = await cg.poolOhlcv(statePool, 'hour', { limit: 25, beforeTimestamp: launchedSec + 25 * 3600 })
      counts.fetched += 1
      if (!res) counts.noCandles += 1
      info.lateVolumeUsd = res ? lateVolumeUsd(parseCandles(res.data), launchedSec) : null
      if (counts.fetched % 50 === 0) console.log(`  ${counts.fetched} fetched`)
    }
    const next = survived(m.reserveUsd, launch.reserveAtDiscovery, info.lateVolumeUsd)
    if (m.survived) counts.survivedBefore += 1
    if (next) counts.survivedAfter += 1
    await db.update(t.measurements).set({ survived: next, infoJson: JSON.stringify(info) }).where(and(eq(t.measurements.mint, launch.mint), eq(t.measurements.horizon, '24h')))
  }
  console.log('survival', JSON.stringify(counts))
}

const measured = reportsOnly || survivalOnly ? [] : await db
  .select({ launch: t.launches, m: t.measurements })
  .from(t.launches)
  .innerJoin(t.measurements, and(eq(t.measurements.mint, t.launches.mint), eq(t.measurements.horizon, '24h')))
  .where(inArray(t.launches.stage, ['measured24h', 'done']))
console.log(`${measured.length} measured launches`)

// 1. Liquidity cap, from stored values only.
let capped = 0
for (const { launch, m } of measured) {
  const rows = await db.select().from(t.walletRoles).where(eq(t.walletRoles.mint, launch.mint))
  const cap = capUnrealized(rows, m.reserveUsd)
  if (cap.factor < 1) {
    capped += 1
    for (const w of cap.wallets) {
      await db.update(t.walletRoles).set({ unrealizedUsd: w.unrealizedUsd }).where(and(eq(t.walletRoles.mint, w.mint), eq(t.walletRoles.wallet, w.wallet)))
    }
  }
  const info = JSON.parse(m.infoJson ?? '{}')
  info.unrealizedGainRawUsd ??= cap.rawGainUsd
  info.unrealizedCapFactor = (info.unrealizedCapFactor ?? 1) * cap.factor
  await db.update(t.measurements).set({ infoJson: JSON.stringify(info) }).where(and(eq(t.measurements.mint, launch.mint), eq(t.measurements.horizon, '24h')))
}
console.log(`unrealized cap applied to ${capped} launches`)
console.log('smart wallets', await runSmartWallets(deps))
const smartWallets = new Map((await db.select().from(t.smartWallets)).map((s) => [s.wallet, s.label] as const))

// 2–3. Launch tracing tie-break and sniper roles.
const changes = { relabelled: 0, excluded: 0, roles: {} as Record<string, number> }
let done = 0
for (const { launch, m } of measured) {
  done += 1
  const info = JSON.parse(m.infoJson ?? '{}')
  const created = Date.parse(launch.createdAt)
  let launchPool = launch.launchPool ?? launch.pool
  let launchedAt = launch.launchedAt ?? launch.createdAt
  let launchpad = launch.launchpad

  if (launch.launchpad !== 'pump-fun') {
    const first = earliestPool((await cg.tokenPools(launch.mint))?.data)
    if (first && Date.parse(first.createdAt) < created - OLD_TOKEN_MS) {
      await db.update(t.launches).set({ stage: 'excluded', dueAt: null }).where(eq(t.launches.mint, launch.mint))
      changes.excluded += 1
      continue
    }
    if (first && first.pool !== launchPool && Date.parse(first.createdAt) <= created) {
      launchPool = first.pool
      launchedAt = new Date(first.createdAt).toISOString()
      const bySuffix = detectLaunchpad(first.dex, launch.mint)
      const origin = isLaunchVenue(bySuffix, first.dex) ? bySuffix : detectLaunchpad(first.dex, '')
      if (isLaunchpad(origin)) launchpad = origin
    }
    if (launchpad !== launch.launchpad) {
      changes.relabelled += 1
      console.log(`  ${launch.symbol} ${launch.mint}: ${launch.launchpad} → ${launchpad}`)
    }
  }

  const statePool: string = info.statePool ?? launch.pool
  const launchedSec = Math.floor(Date.parse(launchedAt) / 1000)
  const { band } = await sniperBandFor(deps, { launchPool, statePool, launchedSec, priceUsd: m.priceUsd })

  const [traders, holders] = await Promise.all([cg.topTraders(launch.mint), cg.topHolders(launch.mint)])
  const avgBuy = new Map<string, number | null>()
  const bought = new Map<string, number | null>()
  for (const h of parseHolders(holders?.data)) avgBuy.set(h.wallet, h.avgBuyUsd)
  for (const tr of parseTraders(traders?.data)) {
    bought.set(tr.wallet, tr.buyUsd)
    if (tr.avgBuyUsd !== null) avgBuy.set(tr.wallet, tr.avgBuyUsd)
  }

  const rows = await db.select().from(t.walletRoles).where(eq(t.walletRoles.mint, launch.mint))
  for (const w of rows) {
    if (w.role !== 'developer' && isDust(w, bought.get(w.wallet) ?? null)) {
      await db.delete(t.walletRoles).where(and(eq(t.walletRoles.mint, w.mint), eq(t.walletRoles.wallet, w.wallet)))
      changes.roles['dust removed'] = (changes.roles['dust removed'] ?? 0) + 1
      continue
    }
    // Direct evidence stays; everything else goes through the role rules again.
    if (w.role === 'developer' || (w.role === 'sniper' && w.confidence === 1)) {
      if (w.avgBuyUsd === null && avgBuy.get(w.wallet) != null) {
        await db.update(t.walletRoles).set({ avgBuyUsd: avgBuy.get(w.wallet) }).where(and(eq(t.walletRoles.mint, w.mint), eq(t.walletRoles.wallet, w.wallet)))
      }
      continue
    }
    const cgLabel = w.role === 'smart_money' && w.confidence === 0.8 ? null : w.label
    const avgBuyUsd = avgBuy.get(w.wallet) ?? w.avgBuyUsd ?? null
    const next = assignRole({ wallet: w.wallet, entrySec: w.entrySec, avgBuyUsd, label: cgLabel }, { developer: null, sniperBandUsd: band, smartWallets, sniperWindowSec: cfg.SNIPER_WINDOW_SEC })
    if (next.role !== w.role) {
      const key = `${w.role}→${next.role}`
      changes.roles[key] = (changes.roles[key] ?? 0) + 1
    }
    await db
      .update(t.walletRoles)
      .set({ role: next.role as Role, confidence: next.confidence, label: next.label, avgBuyUsd })
      .where(and(eq(t.walletRoles.mint, w.mint), eq(t.walletRoles.wallet, w.wallet)))
  }

  delete info.sniperCeilingUsd
  info.sniperBandUsd = band
  info.launchPool = launchPool
  info.launchedAt = launchedAt
  info.rechecked = { methodologyVersion: 2, at: new Date().toISOString() }
  await db.update(t.measurements).set({ infoJson: JSON.stringify(info) }).where(and(eq(t.measurements.mint, launch.mint), eq(t.measurements.horizon, '24h')))
  await db.update(t.launches).set({ launchPool, launchedAt, launchpad }).where(eq(t.launches.mint, launch.mint))
  if (done % 20 === 0) console.log(`  ${done}/${measured.length}`)
}
console.log('changes', JSON.stringify(changes))

// Regenerate uncommitted reports with the corrected rows.
const dates = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const reports = await db.select({ date: t.reports.date, cohortDate: t.reports.cohortDate }).from(t.reports).where(isNull(t.reports.commitTx)).orderBy(asc(t.reports.date))
for (const r of reports.filter((x) => !dates.length || dates.includes(x.date))) {
  console.log(`report ${r.date}`, await runDailyReport(deps, { cohortDate: r.cohortDate, force: true }))
}
