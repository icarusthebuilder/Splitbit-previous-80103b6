import { count, eq } from 'drizzle-orm'
import type { Methodology, Status } from '@splitbit/shared'
import type { Deps } from '../deps.ts'
import { JOBS } from '../jobs/index.ts'
import { jobStatuses } from '../jobs/scheduler.ts'
import { methodology as published } from '../methodology.ts'

export const health = (deps: Deps) => ({ ok: true, version: deps.version, time: new Date().toISOString() })

export async function ready(deps: Deps): Promise<{ ok: boolean; db: boolean }> {
  const dbOk = await deps.database.ping()
  return { ok: dbOk, db: dbOk }
}

export async function status(deps: Deps): Promise<Status> {
  const { db, t } = deps.database
  const today = new Date().toISOString().slice(0, 10)
  const [[all], [todays], [reportCount], jobs, [synced]] = await Promise.all([
    db.select({ n: count() }).from(t.launches),
    db.select({ n: count() }).from(t.launches).where(eq(t.launches.cohortDate, today)),
    db.select({ n: count() }).from(t.reports),
    jobStatuses(deps, JOBS),
    db.select().from(t.syncState).where(eq(t.syncState.name, 'lastSyncAt')).limit(1),
  ])
  return {
    ok: true,
    version: deps.version,
    plan: deps.cfg.COINGECKO_PLAN,
    jobs,
    launchesToday: todays?.n ?? 0,
    launchesTotal: all?.n ?? 0,
    reports: reportCount?.n ?? 0,
    coingeckoCallsThisProcess: deps.usage.calls,
    // On the deployed site the collector runs elsewhere; this is when it last copied data here.
    dataSyncedAt: synced?.value ?? null,
  }
}

export const methodology = (deps: Deps): Methodology => published(deps.cfg)
