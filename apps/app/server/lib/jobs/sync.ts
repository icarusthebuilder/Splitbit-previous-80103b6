import { asc, eq, gt, inArray } from 'drizzle-orm'
import { createDatabase, type Database } from '../db/index.ts'
import type { Deps } from '../deps.ts'
import type { Job } from './types.ts'

/**
 * Copies the published data from the collector's local database to the online database the
 * deployed site reads (opsi C). Only what the site shows is copied: measured sampled launches,
 * their measurements and wallet roles, reports and launchpad scores. Raw early trades, unsampled
 * launches and job runs stay local. Incremental (watermark on measurements.at) and idempotent:
 * a failed run leaves the watermark in place and the next run retries.
 */

const WATERMARK = 'measurements.at'
const CHUNK = 200

let cached: { url: string; database: Database; ready: Promise<void> } | null = null

function onlineDatabase(url: string, token: string | undefined): { database: Database; ready: Promise<void> } {
  if (cached?.url !== url) {
    const database = createDatabase(url, token)
    cached = { url, database, ready: database.migrate() }
  }
  return cached
}

const chunks = <T>(xs: T[], n = CHUNK) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n))

export async function runSync(deps: Deps, target?: Database) {
  const url = deps.cfg.SYNC_DATABASE_URL
  if (!target) {
    if (!url) return { skipped: 'no SYNC_DATABASE_URL' }
    if (url === deps.cfg.DATABASE_URL) return { skipped: 'SYNC_DATABASE_URL is the local database' }
    const online = onlineDatabase(url, deps.cfg.SYNC_DATABASE_AUTH_TOKEN)
    await online.ready
    target = online.database
  }
  const { db, t } = deps.database
  const remote = target.db

  const [mark] = await db.select().from(t.syncState).where(eq(t.syncState.name, WATERMARK)).limit(1)
  const since = mark?.value ?? ''

  // Tokens with a new or updated measurement since the last sync.
  const fresh = await db.select({ mint: t.measurements.mint, at: t.measurements.at }).from(t.measurements).where(gt(t.measurements.at, since)).orderBy(asc(t.measurements.at))
  const mints = [...new Set(fresh.map((m) => m.mint))]
  let wallets = 0
  for (const group of chunks(mints, 50)) {
    const [launches, measurements, roles] = await Promise.all([
      db.select().from(t.launches).where(inArray(t.launches.mint, group)),
      db.select().from(t.measurements).where(inArray(t.measurements.mint, group)),
      db.select().from(t.walletRoles).where(inArray(t.walletRoles.mint, group)),
    ])
    wallets += roles.length
    const statements = [
      ...launches.map((l) => remote.insert(t.launches).values(l).onConflictDoUpdate({ target: t.launches.mint, set: l })),
      ...measurements.map((m) => remote.insert(t.measurements).values(m).onConflictDoUpdate({ target: [t.measurements.mint, t.measurements.horizon], set: m })),
      remote.delete(t.walletRoles).where(inArray(t.walletRoles.mint, group)),
      ...chunks(roles).map((rows) => remote.insert(t.walletRoles).values(rows)),
    ]
    await remote.batch(statements as [any, ...any[]])
  }

  // Reports and launchpad scores are small: copy them all (catches regenerated reports and new commits).
  const reports = await db.select().from(t.reports)
  const scores = await db.select().from(t.launchpadDaily)
  const small = [
    ...reports.map((r) => remote.insert(t.reports).values(r).onConflictDoUpdate({ target: t.reports.date, set: r })),
    ...scores.map((s) => remote.insert(t.launchpadDaily).values(s).onConflictDoUpdate({ target: [t.launchpadDaily.date, t.launchpadDaily.launchpad], set: s })),
  ]
  if (small.length) await remote.batch(small as [any, ...any[]])

  const syncedAt = new Date().toISOString()
  await remote.insert(t.syncState).values({ name: 'lastSyncAt', value: syncedAt }).onConflictDoUpdate({ target: t.syncState.name, set: { value: syncedAt } })

  const last = fresh.at(-1)?.at
  if (last) {
    await db.insert(t.syncState).values({ name: WATERMARK, value: last }).onConflictDoUpdate({ target: t.syncState.name, set: { value: last } })
  }
  return { tokens: mints.length, wallets, reports: reports.length, launchpadRows: scores.length }
}

export const syncJob: Job = {
  name: 'syncPublic',
  schedule: '*/15 * * * *',
  ready: true,
  description: 'Copy published data (measured launches, wallet roles, reports, scores) to the online database the site reads.',
  run: (deps) => runSync(deps),
}
