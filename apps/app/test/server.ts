import { createApp as createH3App, createRouter, toWebHandler, type EventHandler } from 'h3'
import type { Deps } from '../server/lib/deps.ts'
import { resetRateLimits, setDeps } from '../server/lib/http.ts'

/**
 * The real Nitro route files mounted on a plain h3 app, so tests exercise the same handlers as the
 * server without building Nuxt. File paths map to routes like Nitro does:
 * `api/v1/tokens/[mint]/breakdown.get.ts` → GET /api/v1/tokens/:mint/breakdown.
 */
const files = import.meta.glob<{ default: EventHandler }>('../server/api/**/*.ts', { eager: true })

function routeOf(file: string): { path: string; method: 'get' | 'use' } {
  let rel = file.replace('../server/', '/').replace(/\.ts$/, '')
  let method: 'get' | 'use' = 'use'
  if (rel.endsWith('.get')) {
    method = 'get'
    rel = rel.slice(0, -'.get'.length)
  }
  const path = rel
    .replace(/\/index$/, '')
    .replace(/\[\.\.\.[^\]]+\]/g, '**')
    .replace(/\[([^\]]+)\]/g, ':$1')
  return { path, method }
}

/** An app with `request(path)` like the server's, backed by the given deps. */
export function createApp(deps: Deps): { request: (path: string, init?: RequestInit) => Promise<Response> } {
  setDeps(deps)
  resetRateLimits()
  const router = createRouter()
  for (const [file, mod] of Object.entries(files)) {
    const { path, method } = routeOf(file)
    if (method === 'use') router.use(path, mod.default)
    else router.get(path, mod.default)
  }
  const app = createH3App()
  app.use(router)
  const handler = toWebHandler(app)
  return { request: (path, init) => handler(new Request(`http://localhost${path}`, init)) }
}
