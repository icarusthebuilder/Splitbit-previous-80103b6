import type { Report } from '@splitbit/shared'
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { createApp } from './server.ts'
import { runDailyReport } from '../server/lib/jobs/report.ts'
import { fairnessScore, summarize } from '../server/lib/pipeline/aggregate.ts'
import { testDeps } from './helpers.ts'

describe('aggregation', () => {
  it('splits cashed-out profit (positive realized PnL) by role and counts underwater retail', () => {
    const s = summarize([
      {
        mint: 'a', symbol: 'A', launchpad: 'pump-fun', survived24h: true,
        wallets: [
          { role: 'developer', realizedUsd: 300, unrealizedUsd: 0 },
          { role: 'sniper', realizedUsd: 500, unrealizedUsd: 200 },
          { role: 'retail', realizedUsd: -50, unrealizedUsd: -10 },
          { role: 'retail', realizedUsd: 0, unrealizedUsd: 100 },
          { role: 'retail', realizedUsd: null, unrealizedUsd: -30 },
          { role: 'retail', realizedUsd: null, unrealizedUsd: null },
        ],
      },
      { mint: 'b', symbol: 'B', launchpad: 'pump-fun', survived24h: false, wallets: [] },
    ])
    // Paper gains (the sniper's +200 and a retail +100 unrealized) are not paid; losses count in full.
    expect(s.profit).toBe(800)
    expect(s.loss).toBe(90)
    expect(s.insiderShare).toBeCloseTo(1)
    expect(s.retailUnderwater).toBeCloseTo(2 / 3)
    expect(s.survival).toBe(0.5)
    expect(s.roles.find((r) => r.role === 'retail')).toMatchObject({ wallets: 3, profitSharePct: 0, underwater24hPct: 66.7 })
    expect(fairnessScore(0, 0, 1)).toBe(100)
    expect(fairnessScore(1, 1, 0)).toBe(0)
  })

  it('shows when one or two launches made most of the profit, and what a typical launch looked like', async () => {
    const { buildHeadline, buildInsights } = await import('../server/lib/pipeline/insights.ts')
    const token = (i: number, devUsd: number, retailUsd: number) => ({
      mint: `m${i}`, symbol: `T${i}`, launchpad: 'pump-fun', survived24h: true,
      wallets: [
        { role: 'developer' as const, realizedUsd: devUsd, unrealizedUsd: 0 },
        { role: 'retail' as const, realizedUsd: retailUsd, unrealizedUsd: 0 },
      ],
    })
    // Ten ordinary launches (insiders take 10%) and one huge launch the developer cashed out.
    const ordinary = Array.from({ length: 10 }, (_, i) => token(i, 100, 900))
    const big = token(99, 50_000, 0)
    const { concentration } = await import('../server/lib/pipeline/aggregate.ts')
    const spread = concentration([...ordinary, big])
    expect(spread.concentration).toMatchObject({ medianInsiderSharePct: 10, launchesWithProfit: 11, minProfitUsd: 100 })
    expect(spread.concentration.topTokens[0]).toMatchObject({ symbol: 'T99', profitSharePct: 83.3, insiderSharePct: 100 })
    expect(spread.dominant).toEqual({ symbols: ['T99'], profitSharePct: 83.3, insiderSharePct: 100, insiderShareWithoutPct: 10 })

    const s = summarize([...ordinary, big])
    expect(buildHeadline(s, spread)).toBe('One launch made 83% of the profit and insiders took 100% of it; in the typical launch insiders took 10%.')
    expect(buildInsights(s, [], [], spread)[0]!.text).toBe("Profit was concentrated: T99 made 83.3% of everything cashed out. Without it, insiders' share falls from 85.0% to 10%.")

    // Spread-out profit keeps the pooled headline and states the typical launch instead.
    const even = concentration(ordinary)
    expect(even.dominant).toBeNull()
    expect(buildHeadline(summarize(ordinary), even)).toMatch(/^Insiders cashed out 10% of the profit/)
    expect(buildInsights(summarize(ordinary), [], [], even)[0]!.text).toMatch(/^In the typical launch \(median of 10 with \$100\+ cashed out\), insiders took 10% of the profit\.$/)

    // Survival is stated as a share, or in words when no launch survived.
    expect(buildInsights(summarize(ordinary), [], [], even).at(-1)!.text).toMatch(/^100\.0% of sampled launches still had liquidity/)
    const dead = ordinary.map((t) => ({ ...t, survived24h: false }))
    expect(buildInsights(summarize(dead), [], [], concentration(dead)).at(-1)!.text).toMatch(/^None of the sampled launches still had liquidity and were still traded 24h later\./)
  })

  it('compares typical launches with the previous cohort when one or two launches drove either total', async () => {
    const { buildInsights } = await import('../server/lib/pipeline/insights.ts')
    const { concentration } = await import('../server/lib/pipeline/aggregate.ts')
    const { slopFindings } = await import('@splitbit/core')
    const token = (i: number, devUsd: number, retailUsd: number) => ({
      mint: `m${i}`, symbol: `T${i}`, launchpad: 'pump-fun', survived24h: true,
      wallets: [
        { role: 'developer' as const, realizedUsd: devUsd, unrealizedUsd: 0 },
        { role: 'retail' as const, realizedUsd: retailUsd, unrealizedUsd: 0 },
      ],
    })
    const ordinary = Array.from({ length: 12 }, (_, i) => token(i, 63, 937))
    const spread = concentration(ordinary)
    const prev = (top: number[], median: number, insiderPct: number) =>
      ({
        roles: [
          { role: 'developer', profitSharePct: insiderPct, underwater24hPct: 0 },
          { role: 'sniper', profitSharePct: 0, underwater24hPct: 0 },
          { role: 'retail', profitSharePct: 100 - insiderPct, underwater24hPct: 30 },
        ],
        concentration: { topTokens: top.map((p, i) => ({ mint: `p${i}`, symbol: `P${i}`, profitSharePct: p, insiderSharePct: 90 })), medianInsiderSharePct: median, launchesWithProfit: 60, minProfitUsd: 100 },
      }) as unknown as Report

    // Previous total came from two launches (36.5% + 33.8%): the pooled 70% → 6.3% drop is not the story; typical launches moved 1.6 pts.
    const skewed = buildInsights(summarize(ordinary), [], [prev([36.5, 33.8, 4], 4.7, 70)], spread)
    expect(skewed[0]).toEqual({
      kind: 'change',
      text: "In the typical launch insiders took 6.3% of the profit, about the same as the previous cohort (4.7%). Pooled shares are not compared: the previous cohort's total came mostly from one or two launches.",
    })
    expect(skewed.filter((i) => i.text.startsWith('In the typical launch'))).toHaveLength(1)
    expect(slopFindings(skewed[0]!.text)).toEqual([])

    // Both cohorts spread out: pooled shares compare as before.
    const plain = buildInsights(summarize(ordinary), [], [prev([20, 10, 5], 5, 30)], spread)
    expect(plain[0]!.text).toMatch(/^Insiders \(developers \+ snipers\) cashed out 6\.3% of the profit, down 23\.7 pts from the previous cohort\.$/)
  })
})

describe('daily report job', () => {
  it('builds, stores and serves a report from measured tokens only', async () => {
    const deps = await testDeps(null, { PUBLIC_URL: 'https://splitbit.example' })
    const { db, t } = deps.database
    expect(await runDailyReport(deps, { cohortDate: '2026-12-07' })).toMatchObject({ skipped: 'no measured tokens' })

    for (let i = 0; i < 12; i++) {
      const mint = `mint${i}`
      const launchpad = i < 6 ? 'pump-fun' : 'meteora-dbc'
      await db.insert(t.launches).values({ mint, pool: `pool${i}`, launchpad, symbol: `T${i}`, createdAt: '2026-12-07T10:00:00Z', discoveredAt: '2026-12-07T10:01:00Z', cohortDate: '2026-12-07', sampled: true, stage: 'measured24h' })
      await db.insert(t.measurements).values({ mint, horizon: '24h', at: '2026-12-08T10:00:00Z', reserveUsd: 10_000, survived: i % 3 === 0 })
      await db.insert(t.walletRoles).values([
        { mint, wallet: `dev${i}`, role: 'developer', confidence: 1, realizedUsd: launchpad === 'pump-fun' ? 900 : 100, unrealizedUsd: 0 },
        { mint, wallet: `snp${i}`, role: 'sniper', confidence: 1, realizedUsd: 600, unrealizedUsd: 0 },
        { mint, wallet: 'whale', role: 'smart_money', confidence: 1, realizedUsd: 200, unrealizedUsd: 0 },
        { mint, wallet: `r1_${i}`, role: 'retail', confidence: 1, realizedUsd: -100, unrealizedUsd: -20 },
        { mint, wallet: `r2_${i}`, role: 'retail', confidence: 1, realizedUsd: -40, unrealizedUsd: 0 },
        { mint, wallet: `r3_${i}`, role: 'retail', confidence: 1, realizedUsd: 50, unrealizedUsd: 0 },
      ])
    }
    // An unsampled launch counts as seen, not measured.
    await db.insert(t.launches).values({ mint: 'unsampled', pool: 'p', launchpad: 'pump-fun', createdAt: '2026-12-07T11:00:00Z', discoveredAt: '2026-12-07T11:00:00Z', cohortDate: '2026-12-07' })

    // A launch still due a measurement holds the report back until it is measured, or until 08:00 UTC.
    await db.insert(t.launches).values({ mint: 'retry', pool: 'pr', launchpad: 'pump-fun', createdAt: '2026-12-07T23:00:00Z', discoveredAt: '2026-12-07T23:00:00Z', cohortDate: '2026-12-07', sampled: true, stage: 'wait24h' })
    expect(await runDailyReport(deps, { now: new Date('2026-12-09T01:00:00Z') })).toMatchObject({ skipped: 'waiting for 1 measurements' })
    await db.update(t.launches).set({ stage: 'excluded' }).where(eq(t.launches.mint, 'retry'))

    const res = await runDailyReport(deps, { now: new Date('2026-12-09T01:00:00Z') })
    expect(res).toMatchObject({ date: '2026-12-09', cohortDate: '2026-12-07', tokens: 12 })

    const app = createApp(deps)
    const report = (await (await app.request('/api/v1/reports/latest')).json()) as Report
    expect(report.coverage).toEqual({ launchesSeen: 14, sampled: 13, measured: 12, walletsObserved: 72, insufficient: false })
    expect(report.commit.hash).toMatch(/^[0-9a-f]{64}$/)
    expect(report.launchpads.map((l) => l.id)).toEqual(['pump-fun', 'meteora-dbc'])
    const pump = report.launchpads.find((l) => l.id === 'pump-fun')!
    const dbc = report.launchpads.find((l) => l.id === 'meteora-dbc')!
    expect(dbc.fairness).toBeGreaterThan(pump.fairness)
    expect(report.insights.some((i) => i.kind === 'launchpad' && i.text.startsWith('Fairest launchpad: Meteora DBC'))).toBe(true)
    expect(report.headline).toMatch(/^Insiders cashed out \d+% of the profit; 67% of retail wallets are underwater after 24h\.$/)
    expect(report.thread.every((l) => l.length <= 280)).toBe(true)
    expect(report.thread.at(-1)).toContain('https://splitbit.example/r/2026-12-09')
    // Every number in the X thread is taken from the report itself, never typed or computed apart.
    const numbers = (text: string) => text.match(/\d+(?:[.,]\d+)*/g) ?? []
    const { thread, ...rest } = report
    // The cohort date is written as "Dec 7, 2026" in the thread.
    const { dateLabel } = await import('../server/lib/format.ts')
    const known = new Set([...numbers(JSON.stringify(rest)), ...numbers(dateLabel(rest.cohortDate))])
    for (const n of thread.flatMap(numbers)) expect(known, `thread number ${n}`).toContain(n)

    // Every percentage in the report comes from the stored rows: role shares add up to 100.
    expect(report.roles.reduce((a, r) => a + r.profitSharePct, 0)).toBeCloseTo(100, 0)
    const league = (await (await app.request('/api/v1/launchpads?window=30d')).json()) as any
    expect(league.items.map((x: any) => x.id)).toEqual(['meteora-dbc', 'pump-fun'])

    // A published report is final: a restart or catch-up run leaves its hash alone; `force` is deliberate.
    expect(await runDailyReport(deps, { now: new Date('2026-12-09T05:00:00Z') })).toMatchObject({ skipped: 'already published' })
    expect((await runDailyReport(deps, { now: new Date('2026-12-09T05:00:00Z'), force: true })).hash).not.toBe(res.hash)

    // Once committed on Solana, a report is never regenerated, even forced.
    await db.update(t.reports).set({ commitTx: 'sig' })
    expect(await runDailyReport(deps, { now: new Date('2026-12-09T02:00:00Z'), force: true })).toMatchObject({ skipped: 'already committed' })
    expect(await runDailyReport(deps, { now: new Date('2026-12-09T02:00:00Z') })).toMatchObject({ skipped: 'already committed' })
  })
})

describe('Memo commit', () => {
  it('commits pending reports once and records the tx', async () => {
    const { commitPendingReports, memoText } = await import('../server/lib/jobs/report.ts')
    const none = await testDeps(null)
    expect(await commitPendingReports(none)).toEqual({ skipped: 'no MEMO_SECRET_KEY' })

    const deps = await testDeps(null, { JOBS_ENABLED: 'true', COINGECKO_API_KEY: 'test', MEMO_ENABLED: 'true', MEMO_SECRET_KEY: 'test-secret' })
    const { db, t } = deps.database
    await db.insert(t.reports).values({ date: '2026-12-09', cohortDate: '2026-12-07', tokens: 1, headline: 'h', json: JSON.stringify({ commit: { hash: 'abc', tx: null } }), hash: 'abc', generatedAt: 'x' })
    const memos: string[] = []
    const fake = async (o: { memo: string }) => (memos.push(o.memo), 'SIG123')
    expect(await commitPendingReports(deps, fake as any)).toEqual({ pending: 1, committed: 1 })
    expect(memos).toEqual([memoText({ date: '2026-12-09', hash: 'abc' })])
    const [row] = await db.select().from(t.reports)
    expect(row!.commitTx).toBe('SIG123')
    expect(JSON.parse(row!.json).commit).toEqual({ hash: 'abc', tx: 'SIG123', cluster: 'devnet' })
    const { solanaRpcUrl } = await import('../server/lib/jobs/report.ts')
    expect(solanaRpcUrl(deps.cfg)).toBe('https://api.devnet.solana.com')
    expect(solanaRpcUrl({ SOLANA_CLUSTER: 'mainnet' })).toBe('https://api.mainnet-beta.solana.com')
    expect(await commitPendingReports(deps, fake as any)).toEqual({ pending: 0, committed: 0 })

    await db.insert(t.reports).values({ date: '2026-12-10', cohortDate: '2026-12-08', tokens: 1, headline: 'h', json: '{}', hash: 'def', generatedAt: 'x' })
    const broke = async () => {
      throw new Error('insufficient funds')
    }
    expect(await commitPendingReports(deps, broke as any)).toMatchObject({ pending: 1, committed: 0, waiting: 'insufficient funds' })
  })

  it('adds a priority fee and records the cluster on mainnet only', async () => {
    const { commitPendingReports, memoPriority } = await import('../server/lib/jobs/report.ts')
    expect(memoPriority({ SOLANA_CLUSTER: 'devnet' })).toBe(0)
    const deps = await testDeps(null, { JOBS_ENABLED: 'true', COINGECKO_API_KEY: 'test', MEMO_ENABLED: 'true', MEMO_SECRET_KEY: 'test-secret', SOLANA_CLUSTER: 'mainnet' })
    const { db, t } = deps.database
    await db.insert(t.reports).values({ date: '2026-12-09', cohortDate: '2026-12-07', tokens: 1, headline: 'h', json: '{}', hash: 'abc', generatedAt: 'x' })
    const seen: { rpcUrl: string; priorityMicroLamports?: number }[] = []
    const fake = async (o: { rpcUrl: string; priorityMicroLamports?: number }) => (seen.push(o), 'SIGM')
    expect(await commitPendingReports(deps, fake as any)).toEqual({ pending: 1, committed: 1 })
    expect(seen[0]!.rpcUrl).toBe('https://api.mainnet-beta.solana.com')
    expect(seen[0]!.priorityMicroLamports).toBeGreaterThan(0)
    const [row] = await db.select().from(t.reports)
    expect(JSON.parse(row!.json).commit).toEqual({ hash: 'abc', tx: 'SIGM', cluster: 'mainnet' })
  })

  it('never commits a report whose links still point to localhost', async () => {
    const { commitPendingReports, hasLocalLinks, LOCAL_LINKS_WAITING } = await import('../server/lib/jobs/report.ts')
    expect(hasLocalLinks('"Full report: http://localhost:5173/r/2026-12-08"')).toBe(true)
    expect(hasLocalLinks('"http://127.0.0.1:8800/r/x"')).toBe(true)
    expect(hasLocalLinks('"https://localhost.example.com/r/x"')).toBe(false)
    expect(hasLocalLinks('"https://splitbit.example/r/2026-12-08"')).toBe(false)

    const deps = await testDeps(null, { JOBS_ENABLED: 'true', COINGECKO_API_KEY: 'test', MEMO_ENABLED: 'true', MEMO_SECRET_KEY: 'test-secret' })
    const { db, t } = deps.database
    const json = (url: string) => JSON.stringify({ thread: [`Full report: ${url}/r/2026-12-08`], commit: { hash: 'h', tx: null } })
    await db.insert(t.reports).values({ date: '2026-12-08', cohortDate: '2026-12-06', tokens: 1, headline: 'h', json: json('http://localhost:5173'), hash: 'h', generatedAt: 'x' })
    const memos: string[] = []
    const fake = async (o: { memo: string }) => (memos.push(o.memo), 'SIG')
    expect(await commitPendingReports(deps, fake as any)).toEqual({ pending: 1, committed: 0, waiting: LOCAL_LINKS_WAITING })
    expect(memos).toEqual([])

    // Regenerated with the public URL, it is committed.
    await db.update(t.reports).set({ json: json('https://splitbit.example') })
    expect(await commitPendingReports(deps, fake as any)).toEqual({ pending: 1, committed: 1 })
  })
})
