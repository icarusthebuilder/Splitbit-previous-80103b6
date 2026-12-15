import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { ATTRIBUTION } from '@splitbit/core'
import type { Report, Role, StandResult } from '@splitbit/shared'
import { dateLabel } from '../format.ts'

/** Share cards (1200×630 PNG) of a report or of one wallet's result, rendered with satori (layout → SVG) and resvg (→ PNG). */

// Resolved from the working directory, not this file: in the built server this file is bundled
// into .output, while the font files stay in node_modules.
const require = createRequire(join(process.cwd(), 'noop.js'))
const font = (pkg: string, file: string) => readFileSync(require.resolve(`@fontsource/${pkg}/files/${file}`))
let fonts: { name: string; data: Buffer; weight: 400 | 700; style: 'normal' }[] | null = null
const loadFonts = () =>
  (fonts ??= [
    { name: 'Inter', data: font('inter', 'inter-latin-400-normal.woff'), weight: 400, style: 'normal' },
    { name: 'Inter', data: font('inter', 'inter-latin-700-normal.woff'), weight: 700, style: 'normal' },
    { name: 'Serif', data: font('source-serif-4', 'source-serif-4-latin-700-normal.woff'), weight: 700, style: 'normal' },
  ])

// Same validated palette as the web app (light mode).
const C = { paper: '#f4f6f8', ink: '#202c39', muted: '#53606d', rule: '#e1e7eb' }
const ROLE: Record<Role, { label: string; color: string }> = {
  developer: { label: 'Developers', color: '#f6d55d' },
  sniper: { label: 'Snipers', color: '#f79090' },
  smart_money: { label: 'Smart money', color: '#accdea' },
  retail: { label: 'Retail', color: '#9dda8f' },
}
const ORDER: Role[] = ['developer', 'sniper', 'smart_money', 'retail']

type Node = { type: string; props: Record<string, unknown> & { style?: Record<string, unknown>; children?: unknown } }
const h = (type: string, style: Record<string, unknown>, children?: unknown): Node => ({ type, props: { style: { display: 'flex', ...style }, children } })

let logoSource: string | undefined

function shareLogo(): Node {
  if (!logoSource) {
    const logo = 'brand/splitbit-512.png'
    const path = ['public', 'apps/app/public', '.output/public']
      .map(directory => join(process.cwd(), directory, logo))
      .find(candidate => existsSync(candidate))
    if (!path) throw new Error('Missing Splitbit share logo')
    logoSource = 'data:image/png;base64,' + readFileSync(path).toString('base64')
  }
  return { type: 'img', props: { src: logoSource, width: 146, height: 40 } }
}

export function cardTree(report: Report, siteHost: string): Node {
  const roles = ORDER.map((r) => report.roles.find((x) => x.role === r)).filter((r): r is NonNullable<typeof r> => !!r)
  const visible = roles.filter((r) => r.profitSharePct > 0)
  return h('div', { width: '100%', height: '100%', boxSizing: 'border-box', background: C.paper, color: C.ink, padding: '48px 64px 40px', flexDirection: 'column', fontFamily: 'Inter' }, [
    h('div', { justifyContent: 'space-between', alignItems: 'center', borderBottom: `3px solid ${C.ink}`, paddingBottom: 14 }, [
      shareLogo(),
      h('div', { fontSize: 19, color: C.muted, letterSpacing: 1.5 }, `SOLANA LAUNCHES · ${dateLabel(report.cohortDate).toUpperCase()}`),
    ]),
    h('div', { fontFamily: 'Serif', fontSize: 50, fontWeight: 700, lineHeight: 1.15, marginTop: 28, maxWidth: 1060 }, report.headline),
    h('div', { flexGrow: 1 }),
    h(
      'div',
      { height: 64, width: '100%' },
      visible.map((r, i) =>
        h(
          'div',
          {
            width: `${r.profitSharePct}%`,
            minWidth: 4,
            height: 64,
            background: ROLE[r.role].color,
            marginRight: i === visible.length - 1 ? 0 : 3,
            borderTopLeftRadius: i === 0 ? 6 : 0,
            borderBottomLeftRadius: i === 0 ? 6 : 0,
            borderTopRightRadius: i === visible.length - 1 ? 6 : 0,
            borderBottomRightRadius: i === visible.length - 1 ? 6 : 0,
            alignItems: 'center',
            justifyContent: 'center',
            color: '#202c39',
            fontSize: 26,
            fontWeight: 700,
          },
          r.profitSharePct >= 9 ? `${Math.round(r.profitSharePct)}%` : '',
        ),
      ),
    ),
    h(
      'div',
      { marginTop: 14, fontSize: 22 },
      roles.map((r) =>
        h('div', { alignItems: 'center', marginRight: 34 }, [
          h('div', { width: 18, height: 18, borderRadius: 3, background: ROLE[r.role].color, marginRight: 9 }),
          h('div', {}, `${ROLE[r.role].label} ${r.profitSharePct.toFixed(1)}%`),
        ]),
      ),
    ),
    h('div', { justifyContent: 'space-between', marginTop: 24, paddingTop: 12, borderTop: `1px solid ${C.rule}`, fontSize: 20, color: C.muted }, [
      h('div', {}, `${report.coverage.measured} launches · ${report.coverage.walletsObserved.toLocaleString('en-US')} wallets · ${siteHost}/r/${report.date}`),
      h('div', {}, ATTRIBUTION.plain),
    ]),
  ])
}

const ROLE_SINGULAR: Record<Role, string> = { developer: 'the developer', sniper: 'a sniper', smart_money: 'smart money', retail: 'retail' }
const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
const usdSigned = (x: number) => `${x >= 0 ? '+' : '−'}$${Math.abs(x).toLocaleString('en-US')}`

const tile = (label: string, value: string, note: string, last = false) =>
  h('div', { flexDirection: 'column', flexGrow: 1, flexBasis: 0, borderTop: `3px solid ${C.ink}`, paddingTop: 12, marginRight: last ? 0 : 28 }, [
    h('div', { fontSize: 20, color: C.muted }, label),
    h('div', { fontFamily: 'Serif', fontSize: 52, fontWeight: 700, marginTop: 4 }, value),
    h('div', { fontSize: 18, color: C.muted, marginTop: 2 }, note),
  ])

/** "Where do I stand?" card for one wallet. Every number comes from the stand result. */
export function standCardTree(stand: StandResult, days: number, siteHost: string): Node {
  const s = stand.summary!
  return h('div', { width: '100%', height: '100%', boxSizing: 'border-box', background: C.paper, color: C.ink, padding: '48px 64px 40px', flexDirection: 'column', fontFamily: 'Inter' }, [
    h('div', { justifyContent: 'space-between', alignItems: 'center', borderBottom: `3px solid ${C.ink}`, paddingBottom: 14 }, [
      shareLogo(),
      h('div', { fontSize: 19, color: C.muted, letterSpacing: 1.5 }, `WHERE DO I STAND? · LAST ${days} DAYS`),
    ]),
    h('div', { alignItems: 'center', marginTop: 30 }, [
      h('div', { width: 30, height: 30, borderRadius: 4, background: ROLE[s.role].color, marginRight: 16 }),
      h('div', { fontFamily: 'Serif', fontSize: 50, fontWeight: 700 }, `Wallet ${shortAddress(stand.address)} was mostly ${ROLE_SINGULAR[s.role]}`),
    ]),
    h('div', { fontSize: 26, color: C.muted, marginTop: 10 }, `across ${stand.tokensFound} sampled Solana launch${stand.tokensFound === 1 ? '' : 'es'}, measured 24h after launch.`),
    h('div', { flexGrow: 1 }),
    h('div', {}, [
      tile('PnL at 24h', s.pnlUsd === null ? 'n/a' : usdSigned(s.pnlUsd), s.pnlUsd === null ? 'not reported by CoinGecko' : 'realized + unrealized'),
      tile('Vs observed retail', s.pnlPercentileInRetail === null ? 'n/a' : `${s.pnlPercentileInRetail}%`, s.pnlPercentileInRetail === null ? 'no PnL to compare' : 'of retail wallets beaten, per token'),
      tile('Entry timing', s.avgEntryPercentile === null ? 'n/a' : `${s.avgEntryPercentile}%`, s.avgEntryPercentile === null ? 'first buy not captured' : 'of retail entries came earlier', true),
    ]),
    h('div', { justifyContent: 'space-between', marginTop: 30, paddingTop: 12, borderTop: `1px solid ${C.rule}`, fontSize: 20, color: C.muted }, [
      h('div', {}, `Check yours: ${siteHost}/stand`),
      h('div', {}, ATTRIBUTION.plain),
    ]),
  ])
}

async function render(tree: Node): Promise<Buffer> {
  const [{ default: satori }, { Resvg }] = await Promise.all([import('satori'), import('@resvg/resvg-js')])
  const svg = await satori(tree as any, { width: 1200, height: 630, fonts: loadFonts() })
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng()
}

export const renderCard = (report: Report, siteHost: string) => render(cardTree(report, siteHost))
export const renderStandCard = (stand: StandResult, days: number, siteHost: string) => render(standCardTree(stand, days, siteHost))
