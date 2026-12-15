/**
 * Dry run of the measurement + report pipeline on real tokens that are already 24–30h old,
 * using a throwaway in-memory database (nothing is stored). Prints the resulting report.
 *   npm run dry-run -w @splitbit/app -- [tokens=12] [databaseUrl]
 * Pass a database URL (e.g. file:./data/preview.db) to keep the result for previewing the UI
 * locally; that database is a preview only and is never deployed.
 * Spends about 7 CoinGecko calls per token.
 */
import { createDatabase } from '../server/lib/db/index.ts'
import { buildDeps } from '../server/lib/deps.ts'
import { loadEnv } from '../server/lib/env.ts'
import { measureLaunch } from '../server/lib/jobs/measure.ts'
import { runDailyReport } from '../server/lib/jobs/report.ts'
import { detectLaunchpad, isLaunchpad, QUOTE_MINTS } from '../server/lib/pipeline/launchpad.ts'
import { parsePools } from '../server/lib/pipeline/parse.ts'

const n = Number(process.argv[2] ?? 12)
const url = process.argv[3] ?? ':memory:'
const cfg = loadEnv({ ...process.env, DATABASE_URL: url, JOBS_ENABLED: 'false' })
const database = createDatabase(url)
await database.migrate()
const deps = buildDeps(cfg, database)
if (!deps.coingecko) throw new Error('COINGECKO_API_KEY is not set')
const { db, t } = database

const pools = []
for (const page of [1, 2, 3, 4, 5]) {
  const res = await deps.coingecko.megafilter({ sort: 'pool_created_at_desc', reserve_in_usd_min: cfg.MIN_RESERVE_USD, pool_created_hour_min: 24, pool_created_hour_max: 30, include: 'base_token', page })
  pools.push(...parsePools(res.data).filter((p) => !QUOTE_MINTS.has(p.mint) && isLaunchpad(detectLaunchpad(p.dex, p.mint))))
}
const picked = [...new Map(pools.map((p) => [p.mint, p])).values()].slice(0, n)
console.log(`picked ${picked.length} pools created 24–30h ago`)

const now = new Date()
for (const p of picked) {
  const cohortDate = p.createdAt.slice(0, 10)
  await db.insert(t.launches).values({ mint: p.mint, pool: p.pool, dex: p.dex ?? null, launchpad: detectLaunchpad(p.dex, p.mint), symbol: p.symbol, name: p.name, createdAt: p.createdAt, discoveredAt: p.createdAt, cohortDate, reserveAtDiscovery: p.reserveUsd, source: 'megafilter', sampled: true, stage: 'wait24h', dueAt: now.toISOString() })
  const launch = (await db.select().from(t.launches)).find((l) => l.mint === p.mint)!
  const result = await measureLaunch(deps, launch, new Date(Math.max(now.getTime(), Date.parse(p.createdAt) + 31 * 3_600_000)))
  const roles = await db.select().from(t.walletRoles)
  const mine = roles.filter((r) => r.mint === p.mint)
  const count = (role: string) => mine.filter((r) => r.role === role).length
  console.log(`${(p.symbol ?? '?').padEnd(12)} ${launch.launchpad?.padEnd(18)} ${result.padEnd(9)} dev ${count('developer')} snp ${count('sniper')} smart ${count('smart_money')} retail ${count('retail')}`)
}

const cohorts = [...new Set(picked.map((p) => p.createdAt.slice(0, 10)))]
for (const cohortDate of cohorts) {
  await runDailyReport(deps, { cohortDate, now })
}
const reports = await db.select().from(t.reports)
for (const r of reports) {
  const rep = JSON.parse(r.json)
  console.log('\n=== report', rep.date, 'cohort', rep.cohortDate)
  console.log(rep.headline)
  console.log(JSON.stringify({ coverage: rep.coverage, totals: rep.totals }))
  for (const role of rep.roles) console.log(' ', role.role.padEnd(12), `${role.profitSharePct}% of profit`, `${role.wallets} wallets`, `median $${role.medianPnlUsd}`, role.underwater24hPct !== undefined ? `underwater ${role.underwater24hPct}%` : '')
  for (const l of rep.launchpads) console.log('  lp', l.id.padEnd(18), 'fair', l.fairness, 'tokens', l.tokens, 'insider', l.insiderSharePct, 'underwater', l.retailUnderwaterPct, 'survival', l.survival24hPct)
  for (const i of rep.insights) console.log('  •', i.text)
}
console.log('\nCoinGecko calls:', deps.usage.calls)
database.close()
