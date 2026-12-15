import type { Concentration, Insight, LaunchpadDay, Report } from '@splitbit/shared'
import { dateLabel } from '../format.ts'
import { plainLaunchpadName } from '../methodology.ts'
import type { concentration, summarize } from './aggregate.ts'

type Summary = ReturnType<typeof summarize>
type Spread = ReturnType<typeof concentration>
const fmtUsd = (n: number) => (Math.abs(n) >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : Math.abs(n) >= 1_000 ? `$${(n / 1_000).toFixed(1)}k` : `$${Math.round(n)}`)
const pts = (d: number) => `${Math.abs(d).toFixed(1)} pts`
const MIN_LAUNCHPAD_TOKENS = 5
/** One or two launches made at least half of the profit (as `concentration().dominant`, from a stored report). */
const skewed = (c: Concentration) => (c.topTokens[0]?.profitSharePct ?? 0) >= 50 || (c.topTokens[0]?.profitSharePct ?? 0) + (c.topTokens[1]?.profitSharePct ?? 0) >= 50

/**
 * "What this means": every sentence is built only from numbers in this report and the previous
 * reports, so the text can never claim more than the data shows.
 */
export function buildInsights(s: Summary, launchpads: LaunchpadDay[], previous: Report[], spread?: Spread): Insight[] {
  const out: Insight[] = []
  const insiderPct = s.insiderShare * 100
  const underwaterPct = s.retailUnderwater * 100

  const prev = previous[0]
  // When one or two launches drove either cohort's total, pooled shares are not comparable: compare typical launches.
  const prevSkewed = !!prev?.concentration && skewed(prev.concentration)
  const typicalChange = !!prev?.concentration && !!spread && (prevSkewed || !!spread.dominant)
  if (prev && typicalChange) {
    const now = spread!.concentration.medianInsiderSharePct
    const before = prev.concentration!.medianInsiderSharePct
    const d = now - before
    const why = `${prevSkewed ? "the previous cohort's" : "this cohort's"} total came mostly from one or two launches`
    out.push({
      kind: 'change',
      text:
        Math.abs(d) >= 2
          ? `In the typical launch insiders took ${now}% of the profit, ${d > 0 ? 'up' : 'down'} from ${before}% in the previous cohort. Pooled shares are not compared: ${why}.`
          : `In the typical launch insiders took ${now}% of the profit, about the same as the previous cohort (${before}%). Pooled shares are not compared: ${why}.`,
    })
  } else if (prev) {
    const prevInsider = prev.roles.filter((r) => r.role === 'developer' || r.role === 'sniper').reduce((a, r) => a + r.profitSharePct, 0)
    const d = insiderPct - prevInsider
    if (Math.abs(d) >= 2) out.push({ kind: 'change', text: `Insiders (developers + snipers) cashed out ${insiderPct.toFixed(1)}% of the profit, ${d > 0 ? 'up' : 'down'} ${pts(d)} from the previous cohort.` })
    else out.push({ kind: 'change', text: `Insiders cashed out ${insiderPct.toFixed(1)}% of the profit, about the same as the previous cohort (${prevInsider.toFixed(1)}%).` })
  }
  if (previous.length >= 3) {
    const avg = previous.slice(0, 7).reduce((a, r) => a + (r.roles.find((x) => x.role === 'retail')?.underwater24hPct ?? 0), 0) / Math.min(7, previous.length)
    const d = underwaterPct - avg
    if (Math.abs(d) >= 3) out.push({ kind: 'change', text: `${underwaterPct.toFixed(1)}% of retail wallets were underwater after 24h, ${d > 0 ? 'worse' : 'better'} than the recent average of ${avg.toFixed(1)}%.` })
  }

  // Right after the changes, so the X thread carries it: pooled shares can hang on one or two launches.
  if (spread?.dominant) {
    const d = spread.dominant
    const them = d.symbols.length === 1 ? 'it' : 'them'
    const verb = d.insiderShareWithoutPct <= insiderPct ? 'falls' : 'rises'
    out.push({
      kind: 'lesson',
      text: `Profit was concentrated: ${d.symbols.join(' and ')} made ${d.profitSharePct}% of everything cashed out. Without ${them}, insiders' share ${verb} from ${insiderPct.toFixed(1)}% to ${d.insiderShareWithoutPct}%.`,
    })
  } else if (spread && spread.concentration.launchesWithProfit >= 10 && !typicalChange) {
    const c = spread.concentration
    out.push({ kind: 'lesson', text: `In the typical launch (median of ${c.launchesWithProfit} with $${c.minProfitUsd}+ cashed out), insiders took ${c.medianInsiderSharePct}% of the profit.` })
  }

  const ranked = launchpads.filter((l) => l.tokens >= MIN_LAUNCHPAD_TOKENS).sort((a, b) => b.fairness - a.fairness)
  if (ranked.length >= 2) {
    const best = ranked[0]!
    const worst = ranked[ranked.length - 1]!
    out.push({
      kind: 'launchpad',
      text: `Fairest launchpad: ${plainLaunchpadName(best.id)}, score ${best.fairness} (insiders cashed out ${best.insiderSharePct}% of profit). Least fair: ${plainLaunchpadName(worst.id)}, score ${worst.fairness} (insiders took ${worst.insiderSharePct}%).`,
    })
  } else if (ranked.length === 1) {
    out.push({ kind: 'launchpad', text: `${plainLaunchpadName(ranked[0]!.id)} was the only launchpad with ${MIN_LAUNCHPAD_TOKENS}+ sampled tokens (score ${ranked[0]!.fairness}).` })
  }

  const snipers = s.roles.find((r) => r.role === 'sniper')!
  if (snipers.wallets > 0 && s.wallets > 0) {
    const walletShare = (snipers.wallets / s.wallets) * 100
    const ratio = walletShare > 0 ? snipers.profitSharePct / walletShare : 0
    if (ratio >= 1.5) out.push({ kind: 'lesson', text: `Snipers were ${walletShare.toFixed(1)}% of observed wallets but cashed out ${snipers.profitSharePct}% of the profit: ${ratio.toFixed(1)}× their weight. Buying after the first minute means buying from them.` })
  }
  out.push({
    kind: 'lesson',
    text: `${s.survival > 0 ? `${(s.survival * 100).toFixed(1)}% of sampled launches still had` : 'None of the sampled launches still had'} liquidity and were still traded 24h later. Across ${s.tokens} tokens, observed wallets cashed out ${fmtUsd(s.profit)} in profit, and wallets in the red were down ${fmtUsd(s.loss)}.`,
  })
  return out
}

export function buildHeadline(s: Summary, spread?: Spread): string {
  // When one or two launches made most of the profit, the pooled share describes them, not a typical launch: say so.
  const d = spread?.dominant
  if (d) {
    const who = d.symbols.length === 1 ? 'One launch' : 'Two launches'
    return `${who} made ${d.profitSharePct.toFixed(0)}% of the profit and insiders took ${d.insiderSharePct.toFixed(0)}% of it; in the typical launch insiders took ${spread!.concentration.medianInsiderSharePct.toFixed(0)}%.`
  }
  return `Insiders cashed out ${(s.insiderShare * 100).toFixed(0)}% of the profit; ${(s.retailUnderwater * 100).toFixed(0)}% of retail wallets are underwater after 24h.`
}

/** A ready-to-post X thread. Numbers come only from the report. */
export function buildThread(r: Pick<Report, 'cohortDate' | 'coverage' | 'roles' | 'launchpads' | 'headline' | 'insights'>, url: string): string[] {
  const role = (x: string) => r.roles.find((y) => y.role === x)!
  const lines = [
    `Who got paid on Solana launches, ${dateLabel(r.cohortDate)}?\n\n${r.headline}\n\n${r.coverage.measured.toLocaleString('en-US')} sampled launches · ${r.coverage.walletsObserved.toLocaleString('en-US')} wallets. 🧵`,
    `Profit cashed out:\n• Developers ${role('developer').profitSharePct}%\n• Snipers ${role('sniper').profitSharePct}%\n• Smart money ${role('smart_money').profitSharePct}%\n• Retail ${role('retail').profitSharePct}%`,
    ...r.insights.slice(0, 2).map((i) => i.text),
    `Full report, launchpad league and "Where do I stand?": ${url}\n\nData: @coingecko_api (CoinGecko API, on-chain data by GeckoTerminal). Built for @superteam Long Tail.`,
  ]
  return lines.map((l) => (l.length > 280 ? `${l.slice(0, 277)}…` : l))
}
