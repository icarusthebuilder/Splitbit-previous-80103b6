import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { createApp } from './server.ts'
import { createDatabase, type Database } from '../server/lib/db/index.ts'
import { buildDeps, type Deps } from '../server/lib/deps.ts'
import { loadEnv } from '../server/lib/env.ts'
import { JOBS } from '../server/lib/jobs/index.ts'
import { runJob } from '../server/lib/jobs/scheduler.ts'

const MINT = 'So11111111111111111111111111111111111111112'
const WALLET = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

let database: Database
let deps: Deps
let app: ReturnType<typeof createApp>

const get = async (path: string) => {
  const res = await app.request(`/api/v1${path}`)
  return { status: res.status, body: (await res.json()) as any, headers: res.headers }
}

beforeAll(async () => {
  database = createDatabase(':memory:')
  await database.migrate()
  deps = buildDeps(loadEnv({ APP_ENV: 'test', DATABASE_URL: ':memory:', STAND_PER_MINUTE: '3' }), database)
  app = createApp(deps)
})

afterAll(() => database.close())

describe('empty database (fresh clone, no key)', () => {
  it('health and readiness', async () => {
    expect((await get('/health')).body.ok).toBe(true)
    expect((await get('/health/ready')).status).toBe(200)
  })

  it('status lists every job as not enabled', async () => {
    const { body } = await get('/status')
    expect(body.launchesTotal).toBe(0)
    expect(body.jobs.map((j: any) => j.name)).toEqual(JOBS.map((j) => j.name))
    expect(body.jobs.every((j: any) => j.enabled === false)).toBe(true)
  })

  it('reports are empty and latest is 404, never invented', async () => {
    expect((await get('/reports')).body).toEqual({ items: [] })
    const latest = await get('/reports/latest')
    expect(latest.status).toBe(404)
    expect(latest.body.code).toBe('not_found')
  })

  it('validates params', async () => {
    expect((await get('/reports/2026-13-99')).status).toBe(400)
    expect((await get('/tokens/not-a-mint/breakdown')).body.code).toBe('bad_address')
    expect((await get(`/tokens/${MINT}/breakdown`)).status).toBe(404)
  })

  it('methodology is public and versioned', async () => {
    const { body, headers } = await get('/methodology')
    expect(body.version).toBe(3)
    expect(body.changes[0]).toMatchObject({ version: 3 })
    expect(body.roles).toHaveLength(4)
    expect(headers.get('cache-control')).toContain('public')
  })

  it('share cards 404 without a report', async () => {
    expect((await get('/og/2026-12-10.png')).status).toBe(404)
    expect((await get('/og/not-a-date.png')).status).toBe(400)
  })

  it('has no example wallets without a report', async () => {
    expect((await get('/wallets/examples')).body).toEqual({ items: [] })
  })

  it('unknown routes are JSON 404', async () => {
    expect((await get('/nope')).body.code).toBe('not_found')
  })
})

describe('with stored data', () => {
  beforeAll(async () => {
    const { db, t } = database
    await db.insert(t.launches).values({
      mint: MINT,
      pool: 'Pool111111111111111111111111111111111111111',
      launchpad: 'pump-fun',
      symbol: 'XYZ',
      createdAt: '2026-12-09T10:00:00Z',
      discoveredAt: '2026-12-09T10:01:00Z',
      cohortDate: new Date().toISOString().slice(0, 10),
      sampled: true,
    })
    await db.insert(t.walletRoles).values([
      { mint: MINT, wallet: WALLET, role: 'retail', confidence: 1, realizedUsd: -10, unrealizedUsd: -5, entrySec: 1800 },
      { mint: MINT, wallet: 'DevWa11et1111111111111111111111111111111111', role: 'developer', confidence: 0.6, realizedUsd: 500, unrealizedUsd: 0, entrySec: 0 },
    ])
    const report = {
      date: '2026-12-10', cohortDate: '2026-12-09', headline: 'Insiders took 40% of the profit; 60% of retail wallets are underwater after 24h.',
      coverage: { launchesSeen: 20, sampled: 12, measured: 12, walletsObserved: 300, insufficient: false },
      roles: [
        { role: 'developer', wallets: 5, profitSharePct: 10, medianPnlUsd: 50 },
        { role: 'sniper', wallets: 20, profitSharePct: 30, medianPnlUsd: 40 },
        { role: 'smart_money', wallets: 2, profitSharePct: 5, medianPnlUsd: 10 },
        { role: 'retail', wallets: 200, profitSharePct: 55, medianPnlUsd: -5, underwater24hPct: 60 },
      ],
    }
    await db.insert(t.reports).values({ date: '2026-12-10', cohortDate: '2026-12-09', tokens: 1, headline: 'h', json: JSON.stringify(report), hash: 'abc', generatedAt: '2026-12-10T01:00:00Z' })
    await db.insert(t.launchpadDaily).values({ date: new Date().toISOString().slice(0, 10), launchpad: 'pump-fun', tokens: 10, fairness: 34, insiderShare: 0.66, retailUnderwater: 0.87, survival: 0.18 })
  })

  it('renders a share card PNG', async () => {
    const res = await app.request('/api/v1/og/latest.png')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
    const bytes = new Uint8Array(await res.arrayBuffer())
    expect([...bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join('')).toBe('PNG')
    expect(res.headers.get('content-disposition')).toBeNull()
    const saved = await app.request('/api/v1/og/2026-12-10.png?download=1')
    expect(saved.headers.get('content-disposition')).toBe('attachment; filename="splitbit-2026-12-10.png"')
  })

  it('renders a "Where do I stand?" card for an observed wallet only', async () => {
    // Three requests fit the test's stand rate limit (3 a minute), so this one also checks the download name.
    const res = await app.request(`/api/v1/og/stand/${WALLET}.png?download=1`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
    expect(res.headers.get('content-disposition')).toBe(`attachment; filename="splitbit-wallet-${WALLET.slice(0, 4)}.png"`)
    expect((await app.request('/api/v1/og/stand/So11111111111111111111111111111111111111112.png')).status).toBe(404)
    expect((await app.request('/api/v1/og/stand/not-a-wallet.png')).status).toBe(400)
  })

  it('serves stored reports', async () => {
    expect((await get('/reports')).body.items[0].date).toBe('2026-12-10')
    expect((await get('/reports/latest')).body.cohortDate).toBe('2026-12-09')
    expect((await get('/reports/2026-12-10')).status).toBe(200)
  })

  it('builds the launchpad league table, with too-small samples last', async () => {
    await database.db.insert(database.t.launchpadDaily).values({ date: new Date().toISOString().slice(0, 10), launchpad: 'bags', tokens: 2, fairness: 90, insiderShare: 0.05, retailUnderwater: 0.1, survival: 1 })
    const { body } = await get('/launchpads')
    expect(body.items.map((r: any) => r.id)).toEqual(['pump-fun', 'bags'])
    expect(body.items[0]).toMatchObject({ id: 'pump-fun', name: 'pump.fun', fairness7d: 34, insiderSharePct: 66 })
    expect((await get('/launchpads/pump-fun')).body.days).toHaveLength(1)
    expect((await get('/launchpads/unknown')).status).toBe(404)
  })

  it('breaks a token down by role', async () => {
    const { body } = await get(`/tokens/${MINT}/breakdown`)
    expect(body.roles).toEqual([
      { role: 'developer', wallets: 1, pnlUsd: 500 },
      { role: 'retail', wallets: 1, pnlUsd: -15 },
    ])
  })

  it('summarizes all measured wallets before limiting the list and uses 24h sources', async () => {
    const { db, t } = database
    const mint = 'So11111111111111111111111111111111111111113'
    const at = '2026-12-02T00:00:00Z'
    await db.insert(t.launches).values({
      mint, pool: 'summary-test', createdAt: at, discoveredAt: at, cohortDate: '2026-12-02',
    })
    expect((await get(`/tokens/${mint}/breakdown`)).body.summary.profitUsd).toBeNull()
    await db.insert(t.measurements).values(['24h', '7d'].map((horizon, index) => ({
      mint, horizon, at: index ? '2026-12-08T00:00:00Z' : at,
      sourcesJson: JSON.stringify([{ endpoint: horizon, fetchedAt: at }]),
    })))
    await db.insert(t.walletRoles).values([
      { mint, wallet: 'unknown', role: 'sniper', confidence: 1 },
      { mint, wallet: 'paper', role: 'retail', confidence: 1, unrealizedUsd: 1000 },
    ])
    expect((await get(`/tokens/${mint}/breakdown`)).body.summary).toMatchObject({
      profitUsd: 0, insiderSharePct: null, wallets: 1,
    })
    await db.insert(t.walletRoles).values(Array.from({ length: 31 }, (_, i) => ({
      mint, wallet: String(i), role: i === 30 ? 'developer' : 'retail',
      confidence: 1, realizedUsd: i === 30 ? 1 : 2,
    })))
    const { body } = await get(`/tokens/${mint}/breakdown`)
    expect(body.wallets).toHaveLength(30)
    expect(body.summary).toMatchObject({ profitUsd: 61, insiderSharePct: 1.6, wallets: 32 })
    expect(body.sources).toEqual([{ endpoint: '24h', fetchedAt: at }])
  })

  it('says so when CoinGecko reported no PnL for a wallet', async () => {
    const { db, t } = deps.database
    const quiet = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
    await db.insert(t.walletRoles).values({ mint: MINT, wallet: quiet, role: 'retail', confidence: 1, realizedUsd: null, unrealizedUsd: null })
    const { body } = await get(`/wallets/${quiet}/stand`)
    expect(body.summary.pnlUsd).toBeNull()
    expect(body.summary.text).toBe('Across 1 sampled token you were mostly retail. CoinGecko reported no PnL for this wallet in these launches.')
    await db.delete(t.walletRoles).where(eq(t.walletRoles.wallet, quiet))
  })

  it('offers example wallets from the latest report', async () => {
    const { db, t } = deps.database
    const mint = 'Ex4mp1eMint11111111111111111111111111111111'
    await db.insert(t.launches).values({ mint, pool: 'ExPool', launchpad: 'pump-fun', symbol: 'EX', createdAt: '2026-12-09T10:00:00Z', discoveredAt: '2026-12-09T10:01:00Z', cohortDate: '2026-12-09', sampled: true })
    await db.insert(t.walletRoles).values([
      { mint, wallet: 'SniperA', role: 'sniper', confidence: 1, realizedUsd: 300, unrealizedUsd: 0 },
      { mint, wallet: 'SniperB', role: 'sniper', confidence: 1, realizedUsd: 50, unrealizedUsd: 10 },
      { mint, wallet: 'RetailWin', role: 'retail', confidence: 1, realizedUsd: 20, unrealizedUsd: 5 },
      { mint, wallet: 'RetailLoss', role: 'retail', confidence: 1, realizedUsd: -40, unrealizedUsd: null },
      { mint, wallet: 'RetailNone', role: 'retail', confidence: 1, realizedUsd: null, unrealizedUsd: null },
      { mint, wallet: 'Dev', role: 'developer', confidence: 1, realizedUsd: 9000, unrealizedUsd: 0 },
    ])
    const { body, headers } = await get('/wallets/examples')
    expect(body.items).toEqual([
      { address: 'SniperA', role: 'sniper', label: 'a sniper', pnlUsd: 300 },
      { address: 'RetailWin', role: 'retail', label: 'a retail winner', pnlUsd: 25 },
      { address: 'RetailLoss', role: 'retail', label: 'a retail loser', pnlUsd: -40 },
    ])
    expect(headers.get('cache-control')).toContain('public')
    await db.delete(t.walletRoles).where(eq(t.walletRoles.mint, mint))
    await db.delete(t.launches).where(eq(t.launches.mint, mint))
  })

  it('explains why a wallet is not found', async () => {
    const { body } = await get('/wallets/9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin/stand')
    expect(body.tokensFound).toBe(0)
    expect(body.note).toMatch(/not observed .* most wallets are not in the sample\.$/)
  })

  it('finds a wallet in the cohorts and rate limits the endpoint', async () => {
    const { body } = await get(`/wallets/${WALLET}/stand`)
    expect(body.tokensFound).toBe(1)
    expect(body.items[0]).toMatchObject({ symbol: 'XYZ', role: 'retail', pnlUsd: -15 })
    expect(body.summary).toMatchObject({ role: 'retail', pnlUsd: -15, pnlPercentileInRetail: 0 })
    expect(body.summary.text).toContain('mostly retail, −$15')
    await get(`/wallets/${WALLET}/stand`)
    await get(`/wallets/${WALLET}/stand`)
    expect((await get(`/wallets/${WALLET}/stand`)).status).toBe(429)
  })

  it('records job runs for /status', async () => {
    await runJob(deps, JOBS[0]!)
    const job = (await get('/status')).body.jobs.find((j: any) => j.name === JOBS[0]!.name)
    expect(job.lastOk).toBe(true)
    expect(job.lastRunAt).not.toBeNull()
  })
})
