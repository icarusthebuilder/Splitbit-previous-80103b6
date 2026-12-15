import { isSolanaAddress } from '@splitbit/core'
import type { Deps } from './deps.ts'
import { reportHeadline } from './api/reports.ts'

export interface PageMeta {
  title: string
  description: string
  image: string
  url: string
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** Open Graph / X card tags for a page. */
export function metaTags(m: PageMeta): string {
  return [
    `<meta property="og:title" content="${esc(m.title)}">`,
    `<meta property="og:description" content="${esc(m.description)}">`,
    `<meta property="og:image" content="${esc(m.image)}">`,
    `<meta property="og:url" content="${esc(m.url)}">`,
    `<meta property="og:type" content="article">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:image" content="${esc(m.image)}">`,
  ].join('')
}

export const titleTag = (title: string) => `<title>${esc(title)}</title>`

/**
 * Link previews for shared pages, so links unfurl on X and chat apps although the site is a SPA:
 * a report page gets its headline and share card, a "Where do I stand?" link that wallet's card.
 * Null for every other page.
 */
export async function pageMeta(deps: Deps, path: string, search: URLSearchParams): Promise<PageMeta | null> {
  const base = deps.cfg.PUBLIC_URL.replace(/\/$/, '')
  const reportPath = /^\/r\/(\d{4}-\d{2}-\d{2})\/?$/.exec(path)
  if (path === '/' || reportPath) {
    const r = await reportHeadline(deps, reportPath?.[1])
    if (!r) return null
    return { title: `Splitbit: ${r.headline}`, description: r.headline, image: `${base}/api/v1/og/${r.date}.png`, url: `${base}/r/${r.date}` }
  }
  const wallet = search.get('wallet')
  if (/^\/stand\/?$/.test(path) && wallet && isSolanaAddress(wallet)) {
    return {
      title: 'Splitbit: where does this wallet stand?',
      description: 'Role, PnL and rank against retail across sampled Solana launches, measured 24h after launch.',
      image: `${base}/api/v1/og/stand/${wallet}.png`,
      url: `${base}/stand?wallet=${wallet}`,
    }
  }
  return null
}
