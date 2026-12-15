import { and, asc, eq, lte } from 'drizzle-orm'
import type { Deps } from '../deps.ts'
import { parseTrades } from '../pipeline/parse.ts'
import type { Job } from './types.ts'
import { EARLY_OFFSETS_MIN } from './watcher.ts'

const MEASURE_AFTER_MS = 24 * 3_600_000
const BATCH = 40

/**
 * Captures the first trades of sampled launches at +2, +10 and +30 minutes. The trades
 * endpoint only returns the latest 300 trades, so the first buyers (snipers) must be recorded
 * while they are still in that window.
 */
export async function runEarlyTrades(deps: Deps, now = new Date()) {
  const cg = deps.coingecko
  if (!cg) return { skipped: 'no CoinGecko key' }
  const { db, t } = deps.database
  const nowIso = now.toISOString()

  const due = await db
    .select()
    .from(t.launches)
    .where(and(eq(t.launches.stage, 'early'), lte(t.launches.dueAt, nowIso)))
    .orderBy(asc(t.launches.dueAt))
    .limit(BATCH)

  let captured = 0
  let trades = 0
  for (const launch of due) {
    const created = Date.parse(launch.createdAt)
    try {
      const res = await cg.poolTrades(launch.pool)
      const rows = res ? parseTrades(res.data, launch.mint) : []
      if (rows.length) {
        await db
          .insert(t.earlyTrades)
          .values(
            rows.map((r) => ({
              tx: r.tx,
              mint: launch.mint,
              pool: launch.pool,
              wallet: r.wallet,
              kind: r.kind,
              volumeUsd: r.volumeUsd,
              priceUsd: r.priceUsd,
              at: r.at,
              secAfterLaunch: Math.round((Date.parse(r.at) - created) / 1000),
            })),
          )
          .onConflictDoNothing()
        trades += rows.length
      }
      captured += 1
    } catch {
      // A failed capture is skipped, not retried: the window has moved on. Recorded via attempts.
      await db.update(t.launches).set({ attempts: launch.attempts + 1 }).where(eq(t.launches.mint, launch.mint))
    }
    const done = launch.earlyCaptures + 1
    const nextOffset = EARLY_OFFSETS_MIN[done]
    const next =
      nextOffset === undefined
        ? { stage: 'wait24h', dueAt: new Date(created + MEASURE_AFTER_MS).toISOString() }
        : { stage: 'early', dueAt: new Date(Math.max(created + nextOffset * 60_000, now.getTime())).toISOString() }
    await db.update(t.launches).set({ earlyCaptures: done, ...next }).where(eq(t.launches.mint, launch.mint))
  }
  return { due: due.length, captured, trades }
}

export const earlyTradesJob: Job = {
  name: 'earlyTrades',
  schedule: '* * * * *',
  ready: true,
  description: 'Capture the first trades of sampled launches at +2, +10 and +30 minutes.',
  run: (deps) => runEarlyTrades(deps),
}
