import { desc, eq } from 'drizzle-orm'
import type { Paged, Report, ReportSummary } from '@splitbit/shared'
import type { Deps } from '../deps.ts'
import { notFound } from '../errors.ts'

/** One report (the latest when no date), exactly as stored and hashed. */
export async function loadReport(deps: Deps, date?: string): Promise<Report> {
  const { db, t } = deps.database
  const query = db.select({ json: t.reports.json }).from(t.reports)
  const [row] = date ? await query.where(eq(t.reports.date, date)).limit(1) : await query.orderBy(desc(t.reports.date)).limit(1)
  if (!row) throw notFound(date ? `No report for ${date}.` : 'No report has been published yet.')
  return JSON.parse(row.json) as Report
}

export async function listReports(deps: Deps, limit: number): Promise<Paged<ReportSummary>> {
  const { db, t } = deps.database
  const rows = await db
    .select({ date: t.reports.date, cohortDate: t.reports.cohortDate, tokens: t.reports.tokens, headline: t.reports.headline, commitTx: t.reports.commitTx })
    .from(t.reports)
    .orderBy(desc(t.reports.date))
    .limit(limit)
  return { items: rows }
}

/** Date and headline of a report (the latest when no date), for link previews. */
export async function reportHeadline(deps: Deps, date?: string): Promise<{ date: string; headline: string } | null> {
  const { db, t } = deps.database
  const q = db.select({ date: t.reports.date, headline: t.reports.headline }).from(t.reports)
  const [r] = date ? await q.where(eq(t.reports.date, date)).limit(1) : await q.orderBy(desc(t.reports.date)).limit(1)
  return r ?? null
}
