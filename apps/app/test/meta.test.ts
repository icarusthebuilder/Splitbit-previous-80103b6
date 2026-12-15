import { describe, expect, it } from 'vitest'
import { metaTags, pageMeta } from '../server/lib/meta.ts'
import { testDeps } from './helpers.ts'

const WALLET = '7moqFjvm2MwAiMtCZoqYoTAPzRBxxMRT2ddyHThQuWjr'

describe('link previews', () => {
  it('give report pages their headline and card, stand links the wallet card, nothing else', async () => {
    const deps = await testDeps(null, { PUBLIC_URL: 'https://splitbit.example/' })
    const q = (s = '') => new URLSearchParams(s)
    expect(await pageMeta(deps, '/', q())).toBeNull() // no report yet

    const { db, t } = deps.database
    for (const date of ['2026-12-08', '2026-12-09']) {
      await db.insert(t.reports).values({ date, cohortDate: date, tokens: 80, headline: `Insiders cashed out 70% <${date}>`, json: '{}', hash: date, generatedAt: date })
    }
    expect(await pageMeta(deps, '/', q())).toMatchObject({ url: 'https://splitbit.example/r/2026-12-09', image: 'https://splitbit.example/api/v1/og/2026-12-09.png' })
    expect(await pageMeta(deps, '/r/2026-12-08', q())).toMatchObject({ title: 'Splitbit: Insiders cashed out 70% <2026-12-08>' })
    expect(await pageMeta(deps, '/r/2026-01-01', q())).toBeNull()
    expect(await pageMeta(deps, '/stand', q(`wallet=${WALLET}`))).toMatchObject({ image: `https://splitbit.example/api/v1/og/stand/${WALLET}.png` })
    expect(await pageMeta(deps, '/stand', q('wallet=nope'))).toBeNull()
    expect(await pageMeta(deps, '/launchpads', q())).toBeNull()

    // Tag values are escaped.
    const tags = metaTags({ title: 'a "b" <c>', description: 'd', image: 'i', url: 'u' })
    expect(tags).toContain('content="a &quot;b&quot; &lt;c>"')
  })
})
