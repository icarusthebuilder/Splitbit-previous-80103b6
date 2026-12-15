import { ResultCache } from '@splitbit/core'
import type { Report } from '@splitbit/shared'
import { desc, eq } from 'drizzle-orm'
import { getQuery, setResponseHeader, type H3Event } from 'h3'
import type { Deps } from '../deps.ts'
import { notFound } from '../errors.ts'
import { renderCard, renderStandCard } from '../og/card.ts'
import { computeStand } from './wallets.ts'

/** Days covered by the "Where do I stand?" page and its card. */
export const STAND_DAYS = 30

// Keyed by report hash, so a regenerated report gets a fresh card.
const reportCards = new ResultCache<Buffer>(60)
// One wallet's result, cached per wallet and day.
const standCards = new ResultCache<Buffer | null>(200)

/** With `?download=1`, the browser saves the card as `filename` instead of showing it (works on iOS Safari too). */
export function downloadAs(event: H3Event, filename: string) {
  if (getQuery(event).download === '1') setResponseHeader(event, 'Content-Disposition', `attachment; filename="${filename}"`)
}

const host = (deps: Deps) => new URL(deps.cfg.PUBLIC_URL).host

/** Share card of a report: `name` is a date (validated by the caller) or "latest". */
export async function reportCard(deps: Deps, name: string): Promise<Buffer> {
  const { db, t } = deps.database
  const query = db.select({ json: t.reports.json, hash: t.reports.hash }).from(t.reports)
  const [row] = name === 'latest' ? await query.orderBy(desc(t.reports.date)).limit(1) : await query.where(eq(t.reports.date, name)).limit(1)
  if (!row) throw notFound('No report for that date.')
  return reportCards.get(row.hash, 24 * 3_600_000, () => renderCard(JSON.parse(row.json) as Report, host(deps)))
}

/** Share card of one wallet's "Where do I stand?" result. */
export async function standCard(deps: Deps, address: string): Promise<Buffer> {
  const key = `${address}:${new Date().toISOString().slice(0, 10)}`
  const png = await standCards.get(key, 3_600_000, async () => {
    const stand = await computeStand(deps, address, STAND_DAYS)
    return stand.summary ? renderStandCard(stand, STAND_DAYS, host(deps)) : null
  })
  if (!png) throw notFound('This wallet was not observed in the sampled cohorts.')
  return png
}
