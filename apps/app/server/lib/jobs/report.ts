import { createHash } from 'node:crypto'
import type { Report, Role } from '@splitbit/shared'
import { commitMemo } from '@splitbit/core'
import { and, count, desc, eq, inArray, isNull, lt } from 'drizzle-orm'
import type { Deps } from '../deps.ts'
import { METHODOLOGY_VERSION } from '../methodology.ts'
import { byLaunchpad, concentration, MIN_TOKENS, pct1, summarize, topTokens, usd, type CohortToken } from '../pipeline/aggregate.ts'
import { buildHeadline, buildInsights, buildThread } from '../pipeline/insights.ts'
import type { Job } from './types.ts'

const DAY = 86_400_000
/** A cohort's report is published once every sampled launch is measured, at the latest 56h after the cohort day starts (08:00 UTC two days later). */
export const REPORT_DEADLINE_MS = 56 * 3_600_000
export const isoDay = (d: Date) => d.toISOString().slice(0, 10)

/** SHA-256 of the report content (everything except the commit itself). */
export function reportHash(report: Omit<Report, 'commit'>): string {
  return createHash('sha256').update(JSON.stringify(report)).digest('hex')
}

/** Loads a cohort: sampled launches of that UTC day with a 24h measurement, and their wallets. */
export async function loadCohort(deps: Deps, cohortDate: string): Promise<CohortToken[]> {
  const { db, t } = deps.database
  const rows = await db
    .select({ mint: t.launches.mint, symbol: t.launches.symbol, launchpad: t.launches.launchpad, survived: t.measurements.survived })
    .from(t.launches)
    .innerJoin(t.measurements, and(eq(t.measurements.mint, t.launches.mint), eq(t.measurements.horizon, '24h')))
    .where(and(eq(t.launches.cohortDate, cohortDate), eq(t.launches.sampled, true)))
  if (!rows.length) return []
  const wallets = await db
    .select()
    .from(t.walletRoles)
    .where(inArray(t.walletRoles.mint, rows.map((r) => r.mint)))
  const byMint = new Map<string, CohortToken['wallets']>()
  for (const w of wallets) byMint.set(w.mint, [...(byMint.get(w.mint) ?? []), { role: w.role as Role, realizedUsd: w.realizedUsd, unrealizedUsd: w.unrealizedUsd }])
  return rows.map((r) => ({ mint: r.mint, symbol: r.symbol, launchpad: r.launchpad ?? 'unknown', survived24h: !!r.survived, wallets: byMint.get(r.mint) ?? [] }))
}

/**
 * Builds and stores the report for one cohort day. Never invents a report for a day without data.
 * A published report is final: later runs (a restart, a catch-up) leave it and its hash alone.
 * `force` regenerates an uncommitted report on purpose (a documented methodology correction).
 */
export async function runDailyReport(deps: Deps, opts: { now?: Date; cohortDate?: string; force?: boolean } = {}) {
  const now = opts.now ?? new Date()
  const cohortDate = opts.cohortDate ?? isoDay(new Date(now.getTime() - 2 * DAY))
  const date = isoDay(new Date(Date.parse(cohortDate) + 2 * DAY))
  const { db, t } = deps.database

  // A report whose hash is committed on Solana is final; a published one is regenerated only on purpose.
  const [existing] = await db.select({ commitTx: t.reports.commitTx }).from(t.reports).where(eq(t.reports.date, date)).limit(1)
  if (existing?.commitTx) return { cohortDate, skipped: 'already committed' }
  if (existing && !opts.force) return { cohortDate, skipped: 'already published' }

  // Wait for launches still due a measurement (a retry runs at 30h), up to a deadline.
  const [pending] = await db
    .select({ n: count() })
    .from(t.launches)
    .where(and(eq(t.launches.cohortDate, cohortDate), eq(t.launches.sampled, true), inArray(t.launches.stage, ['early', 'wait24h'])))
  if ((pending?.n ?? 0) > 0 && now.getTime() < Date.parse(cohortDate) + REPORT_DEADLINE_MS) {
    return { cohortDate, skipped: `waiting for ${pending!.n} measurements` }
  }

  const tokens = await loadCohort(deps, cohortDate)
  if (!tokens.length) return { cohortDate, skipped: 'no measured tokens' }

  const [seen] = await db.select({ n: count() }).from(t.launches).where(eq(t.launches.cohortDate, cohortDate))
  const [sampled] = await db.select({ n: count() }).from(t.launches).where(and(eq(t.launches.cohortDate, cohortDate), eq(t.launches.sampled, true)))
  const previous = (await db.select({ json: t.reports.json }).from(t.reports).where(lt(t.reports.date, date)).orderBy(desc(t.reports.date)).limit(7)).map((r) => JSON.parse(r.json) as Report)

  const s = summarize(tokens)
  const launchpads = byLaunchpad(tokens)
  const spread = concentration(tokens)
  const insights = buildInsights(s, launchpads, previous, spread)
  const headline = buildHeadline(s, spread)
  const coverage = { launchesSeen: seen?.n ?? 0, sampled: sampled?.n ?? 0, measured: s.tokens, walletsObserved: s.wallets, insufficient: s.tokens < MIN_TOKENS }
  const body: Omit<Report, 'commit'> = {
    date,
    cohortDate,
    methodologyVersion: METHODOLOGY_VERSION,
    coverage,
    totals: { profitUsd: usd(s.profit), lossUsd: usd(s.loss), survival24hPct: pct1(s.survival) },
    roles: s.roles,
    launchpads,
    topTokens: topTokens(tokens),
    concentration: spread.concentration,
    insights,
    headline,
    thread: buildThread({ cohortDate, coverage, roles: s.roles, launchpads, headline, insights }, `${deps.cfg.PUBLIC_URL.replace(/\/$/, '')}/r/${date}`),
    generatedAt: now.toISOString(),
  }
  const hash = reportHash(body)
  const report: Report = { ...body, commit: { hash, tx: null } }

  const row = { date, cohortDate, tokens: s.tokens, headline, json: JSON.stringify(report), hash, commitTx: null, generatedAt: report.generatedAt }
  await db.insert(t.reports).values(row).onConflictDoUpdate({ target: t.reports.date, set: row })
  await db.delete(t.launchpadDaily).where(eq(t.launchpadDaily.date, cohortDate))
  if (launchpads.length) {
    await db.insert(t.launchpadDaily).values(
      launchpads.map((l) => ({ date: cohortDate, launchpad: l.id, tokens: l.tokens, fairness: l.fairness, insiderShare: l.insiderSharePct / 100, retailUnderwater: l.retailUnderwaterPct / 100, survival: l.survival24hPct / 100 })),
    )
  }
  return { date, cohortDate, tokens: s.tokens, wallets: s.wallets, hash }
}

/** Priority fee for the memo on mainnet (micro-lamports per compute unit; 80,000 units -> 0.0000016 SOL a report). */
export const MAINNET_PRIORITY_MICROLAMPORTS = 20_000
export const memoPriority = (cfg: { SOLANA_CLUSTER: 'devnet' | 'mainnet' }) => (cfg.SOLANA_CLUSTER === 'mainnet' ? MAINNET_PRIORITY_MICROLAMPORTS : 0)

export const solanaRpcUrl = (cfg: { SOLANA_CLUSTER: 'devnet' | 'mainnet'; SOLANA_RPC_URL?: string }) =>
  cfg.SOLANA_RPC_URL ?? (cfg.SOLANA_CLUSTER === 'mainnet' ? 'https://api.mainnet-beta.solana.com' : 'https://api.devnet.solana.com')

/** The memo written on Solana for a report. */
export const memoText = (r: { date: string; hash: string }) => `splitbit report ${r.date} sha256:${r.hash}`

/** A report written while PUBLIC_URL was still local: its links would be frozen into the committed hash. */
export const hasLocalLinks = (json: string) => /\/\/(localhost|127\.0\.0\.1)(?![\w.-])/.test(json)
export const LOCAL_LINKS_WAITING = 'report links point to localhost: set PUBLIC_URL, then npm run recheck -w @splitbit/app -- --reports-only'

/**
 * Commits uncommitted reports' hashes to Solana (Memo program). Once committed, a report is
 * final. Does nothing without MEMO_SECRET_KEY, and never commits a report whose links still point
 * to localhost (regenerate it with the public URL first).
 */
export async function commitPendingReports(deps: Deps, commit = commitMemo) {
  const secretKey = deps.cfg.MEMO_SECRET_KEY
  if (!secretKey) return { skipped: 'no MEMO_SECRET_KEY' }
  if (!deps.cfg.MEMO_ENABLED) return { skipped: 'Memo disabled' }
  const { db, t } = deps.database
  const pending = await db.select().from(t.reports).where(isNull(t.reports.commitTx)).orderBy(desc(t.reports.date)).limit(3)
  let committed = 0
  let held = 0
  for (const r of pending) {
    if (hasLocalLinks(r.json)) {
      held += 1
      continue
    }
    const { commit: proof, ...body } = JSON.parse(r.json) as Report
    if (deps.cfg.APP_ENV === 'production' && (
      proof.tx || proof.hash !== r.hash || reportHash(body) !== r.hash || body.date !== r.date ||
      !body.thread.some(line => line.includes(`${deps.cfg.PUBLIC_URL}/r/${r.date}`))
    )) return { committed, waiting: 'Report integrity or canonical URL mismatch' }
    let tx: string
    try {
      tx = await commit({ cluster: deps.cfg.SOLANA_CLUSTER, rpcUrl: solanaRpcUrl(deps.cfg), secretKey, memo: memoText(r), priorityMicroLamports: memoPriority(deps.cfg) })
    } catch (error) {
      // Usually an unfunded wallet; the report stays published and is committed on a later run.
      return { pending: pending.length, committed, waiting: deps.cfg.APP_ENV === 'production' ? 'Memo verification or submission failed' : String(error instanceof Error ? error.message : error) }
    }
    const report = JSON.parse(r.json) as Report
    report.commit = { hash: r.hash, tx, cluster: deps.cfg.SOLANA_CLUSTER }
    await db.update(t.reports).set({ commitTx: tx, json: JSON.stringify(report) }).where(eq(t.reports.date, r.date))
    committed += 1
  }
  return held ? { pending: pending.length, committed, waiting: LOCAL_LINKS_WAITING } : { pending: pending.length, committed }
}

export const dailyReportJob: Job = {
  name: 'dailyReport',
  schedule: '0 * * * *',
  ready: true,
  description: 'Hourly from 00:00 UTC: once every launch of the cohort of two days ago is measured (at the latest 08:00 UTC), publish its report and launchpad scores. A published report is final.',
  run: (deps) => runDailyReport(deps),
}

export const commitReportsJob: Job = {
  name: 'commitReports',
  schedule: '10,40 * * * *',
  ready: true,
  description: 'Commit the SHA-256 of each new report to Solana (SOLANA_CLUSTER: devnet by default, mainnet for the live site) with the Memo program.',
  run: (deps) => commitPendingReports(deps),
}
