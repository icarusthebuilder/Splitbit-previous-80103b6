import { and, count, eq, like, sql } from 'drizzle-orm'
import type { Deps } from '../deps.ts'
import { detectLaunchpad, isLaunchpad, isLaunchVenue, QUOTE_MINTS } from '../pipeline/launchpad.ts'
import { parsePools, type PoolRow } from '../pipeline/parse.ts'
import { shouldSample, utcDay, utcHour } from '../pipeline/sampling.ts'
import type { Job } from './types.ts'

/** First early-trade capture after the pool was created. */
export const EARLY_OFFSETS_MIN = [2, 10, 30] as const

/**
 * Discovers launches. megafilter (newest pools with at least MIN_RESERVE_USD liquidity) feeds
 * the sample that is followed through the pipeline; new_pools (every new pool, mostly tiny
 * bonding curves) is only counted, for "launches seen" per launchpad.
 */
export async function runWatcher(deps: Deps, now = new Date()) {
  const cg = deps.coingecko
  if (!cg) return { skipped: 'no CoinGecko key' }
  const { db, t } = deps.database
  const nowIso = now.toISOString()

  const liquid = parsePools(
    (
      await cg.megafilter({
        sort: 'pool_created_at_desc',
        reserve_in_usd_min: deps.cfg.MIN_RESERVE_USD,
        include: 'base_token',
        page: 1,
      })
    ).data,
  )
  const fresh = parsePools((await cg.newPools(1)).data)

  let inserted = 0
  let sampled = 0
  const hour = utcHour(nowIso)
  const day = utcDay(nowIso)

  // Samples taken so far this UTC day, per launchpad and hour (counted once, then kept in memory).
  const taken = await db
    .select({ launchpad: t.launches.launchpad, hour: sql<string>`substr(${t.launches.sampledAt}, 1, 13)`, n: count() })
    .from(t.launches)
    .where(and(eq(t.launches.sampled, true), like(t.launches.sampledAt, `${day}%`)))
    .groupBy(t.launches.launchpad, sql`substr(${t.launches.sampledAt}, 1, 13)`)
  const counts = { hour: 0, hourBy: new Map<string, number>(), dayBy: new Map<string, number>() }
  for (const r of taken) {
    const lp = r.launchpad ?? 'unknown'
    counts.dayBy.set(lp, (counts.dayBy.get(lp) ?? 0) + r.n)
    if (r.hour === hour) {
      counts.hour += r.n
      counts.hourBy.set(lp, (counts.hourBy.get(lp) ?? 0) + r.n)
    }
  }
  const noteSampled = (lp: string) => {
    counts.hour += 1
    counts.hourBy.set(lp, (counts.hourBy.get(lp) ?? 0) + 1)
    counts.dayBy.set(lp, (counts.dayBy.get(lp) ?? 0) + 1)
  }

  const store = async (row: PoolRow, source: 'megafilter' | 'new_pools') => {
    if (QUOTE_MINTS.has(row.mint)) return
    const launchpad = detectLaunchpad(row.dex, row.mint)
    if (!isLaunchpad(launchpad) || !isLaunchVenue(launchpad, row.dex)) return
    const isSampled =
      source === 'megafilter' &&
      shouldSample({
        dailyCap: deps.cfg.COHORT_SAMPLE_SIZE,
        sampledThisHour: counts.hour,
        sampledThisHourForLaunchpad: counts.hourBy.get(launchpad) ?? 0,
        sampledTodayForLaunchpad: counts.dayBy.get(launchpad) ?? 0,
        reserveUsd: row.reserveUsd,
        minReserveUsd: deps.cfg.MIN_RESERVE_USD,
      })
    const firstDue = new Date(Date.parse(row.createdAt) + EARLY_OFFSETS_MIN[0] * 60_000)
    const result = await db
      .insert(t.launches)
      .values({
        mint: row.mint,
        pool: row.pool,
        dex: row.dex ?? null,
        launchpad,
        symbol: row.symbol,
        name: row.name,
        createdAt: row.createdAt,
        discoveredAt: nowIso,
        cohortDate: utcDay(row.createdAt),
        reserveAtDiscovery: row.reserveUsd,
        source,
        sampled: isSampled,
        sampledAt: isSampled ? nowIso : null,
        stage: isSampled ? 'early' : 'seen',
        dueAt: isSampled ? (firstDue > now ? firstDue : now).toISOString() : null,
      })
      .onConflictDoNothing()
      .returning({ mint: t.launches.mint })
    if (result.length) {
      inserted += 1
      if (isSampled) {
        sampled += 1
        noteSampled(launchpad)
      }
    } else if (source === 'megafilter') {
      // Seen first as a tiny new pool, now liquid: upgrade it into the sample if there is room.
      const [existing] = await db.select().from(t.launches).where(eq(t.launches.mint, row.mint)).limit(1)
      if (existing && !existing.sampled && isSampled) {
        await db
          .update(t.launches)
          .set({ pool: row.pool, dex: row.dex ?? null, launchpad, source, reserveAtDiscovery: row.reserveUsd, sampled: true, sampledAt: nowIso, stage: 'early', dueAt: nowIso })
          .where(eq(t.launches.mint, row.mint))
        sampled += 1
        noteSampled(launchpad)
      }
    }
  }

  for (const row of liquid) await store(row, 'megafilter')
  for (const row of fresh) await store(row, 'new_pools')
  return { liquidPools: liquid.length, newPools: fresh.length, inserted, sampled }
}

export const watcherJob: Job = {
  name: 'watcher',
  schedule: '*/2 * * * *',
  ready: true,
  description: 'Discover new Solana pools (megafilter for the liquid sample, new_pools for counts).',
  run: (deps) => runWatcher(deps),
}
