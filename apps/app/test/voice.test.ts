import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { slopFindings } from '@splitbit/core'
import type { Report } from '@splitbit/shared'
import { describe, expect, it } from 'vitest'
import { byLaunchpad, concentration, summarize, type CohortToken } from '../server/lib/pipeline/aggregate.ts'
import { buildHeadline, buildInsights, buildThread } from '../server/lib/pipeline/insights.ts'
import { loadEnv } from '../server/lib/env.ts'
import { methodology } from '../server/lib/methodology.ts'

const ROOT = join(import.meta.dirname, '..', '..', '..')
const APP = join(import.meta.dirname, '..')

describe('plain voice guard (from euto-protocol natural_voice)', () => {
  it('flags generic machine phrasing and passes plain sentences', () => {
    expect(slopFindings("Let's dive into the future of launches!!")).toEqual(["Let's dive", 'the future of', 'several exclamation marks'])
    expect(slopFindings('This is not just data, it is a story.')).toHaveLength(1)
    expect(slopFindings('Insiders won — retail lost.')).toEqual(['em dash'])
    expect(slopFindings('HUGE day for #solana 🚀🔥')).toEqual(expect.arrayContaining(['HUGE', 'hashtag', 'more than one emoji']))
    expect(slopFindings('Imagine buying early.')).toEqual(['Imagine'])
    expect(slopFindings('Seamlessly unlock alpha.')).toEqual(['Seamlessly', 'unlock'])
    expect(slopFindings("Insiders cashed out 70% of the profit; 23% of retail wallets are underwater after 24h. 🧵")).toEqual([])
    expect(slopFindings('PnL —')).toEqual(['em dash'])
    expect(slopFindings('—')).toEqual([])
    // UI source and markdown: only the wording rules apply.
    expect(slopFindings('![Daily report](a.png) #anchor!', { prose: false })).toEqual([])
  })
})

/** Launches on three launchpads, snipers far above their weight, plus one launch that dwarfs the rest. */
function cohort(withGiant: boolean): CohortToken[] {
  const tokens: CohortToken[] = []
  const pads = ['pumpswap', 'pump-fun', 'meteora-dbc']
  pads.forEach((launchpad, p) => {
    for (let i = 0; i < 6; i++) {
      tokens.push({
        mint: `${launchpad}-${i}`, symbol: `T${p}${i}`, launchpad, survived24h: i % 3 === 0,
        wallets: [
          { role: 'developer', realizedUsd: 100 * (p + 1), unrealizedUsd: 0 },
          { role: 'sniper', realizedUsd: 400 * (p + 1), unrealizedUsd: 50 },
          { role: 'smart_money', realizedUsd: 120, unrealizedUsd: 0 },
          ...Array.from({ length: 8 }, (_, k) => ({ role: 'retail' as const, realizedUsd: k < 2 ? 60 : -40, unrealizedUsd: -5 })),
        ],
      })
    }
  })
  if (withGiant) tokens.push({ mint: 'giant', symbol: 'GIANT', launchpad: 'pump-fun', survived24h: true, wallets: [{ role: 'developer', realizedUsd: 90_000, unrealizedUsd: 0 }] })
  return tokens
}

const previous = (insiderPct: number, underwater: number) =>
  ({
    roles: [
      { role: 'developer', profitSharePct: insiderPct / 2, underwater24hPct: 0 },
      { role: 'sniper', profitSharePct: insiderPct / 2, underwater24hPct: 0 },
      { role: 'retail', profitSharePct: 100 - insiderPct, underwater24hPct: underwater },
    ],
  }) as unknown as Report

describe('every generated sentence reads plainly', () => {
  for (const withGiant of [false, true]) {
    it(`headline, "What this means" and the X thread (${withGiant ? 'one launch dominates' : 'profit spread out'})`, () => {
      const tokens = cohort(withGiant)
      const s = summarize(tokens)
      const spread = concentration(tokens)
      const launchpads = byLaunchpad(tokens)
      const headline = buildHeadline(s, spread)
      const insights = buildInsights(s, launchpads, [previous(40, 20), previous(42, 25), previous(41, 30)], spread)
      expect(insights.length).toBeGreaterThanOrEqual(4)
      const thread = buildThread({ cohortDate: '2026-12-06', coverage: { measured: 1234, walletsObserved: 3502 } as Report['coverage'], roles: s.roles as Report['roles'], launchpads, headline, insights }, 'https://splitbit.example/r/2026-12-08')
      for (const text of [headline, ...insights.map((i) => i.text), ...thread]) expect(slopFindings(text), text).toEqual([])
      expect(thread[0]).toContain('Dec 6, 2026')
      expect(thread[0]).toContain('1,234 sampled launches · 3,502 wallets')
      expect(insights.find((i) => i.kind === 'launchpad')?.text).toMatch(/^Fairest launchpad: [^()]+, score [\d.]+ \(/)
    })
  }

  it('the methodology page', () => {
    const strings: string[] = []
    const walk = (v: unknown): void => {
      if (typeof v === 'string') strings.push(v)
      else if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v === 'object') Object.values(v).forEach(walk)
    }
    walk(methodology(loadEnv({ APP_ENV: 'test' })))
    expect(strings.length).toBeGreaterThan(10)
    for (const text of strings) expect(slopFindings(text), text).toEqual([])
  })

  it('UI text, API notes, README and docs', () => {
    const files = [
      ...['app/views', 'app/components'].flatMap((dir) => readdirSync(join(APP, dir)).map((f) => join(APP, dir, f))),
      join(APP, 'server/lib/api/wallets.ts'),
      join(ROOT, 'README.md'),
      join(ROOT, 'docs/DEPLOY.md'),
      join(ROOT, 'docs/LORE.md'),
    ]
    for (const file of files) expect(slopFindings(readFileSync(file, 'utf8'), { prose: false }), file).toEqual([])
  })
})
