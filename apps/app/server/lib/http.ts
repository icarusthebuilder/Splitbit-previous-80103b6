import { defineEventHandler, getQuery, getRequestHeader, getRequestIP, setResponseHeader, setResponseStatus, type EventHandlerRequest, type H3Event } from 'h3'
import type { ApiError } from '@splitbit/shared'
import type { Deps } from './deps.ts'
import { AppError, tooMany } from './errors.ts'
import { logError } from './log.ts'

/**
 * The glue between Nitro (h3) and Splitbit's framework-free code: dependency access, JSON
 * errors with stable codes, a per-IP rate limit. Every /api/v1 route goes through `api()`, so
 * they all answer the same way.
 */

// ---------- dependencies (built once at boot; tests set their own) ----------

let current: Deps | null = null
let booting: Promise<unknown> | null = null
/** Requests that arrive while the server boots wait for it instead of failing. */
export function setBooting(promise: Promise<unknown>): void {
  booting = promise
}
export const whenReady = (): Promise<unknown> => (booting ?? Promise.resolve()).catch(() => undefined)
export function setDeps(deps: Deps | null): void {
  current = deps
}
export function useDeps(): Deps {
  if (!current) throw new AppError(503, 'starting', 'The server is still starting. Try again in a moment.')
  return current
}

// ---------- errors ----------

/** Maps any thrown value to the API's `{ error, code }` body and a status code. */
export function toApiError(event: H3Event, error: unknown): ApiError {
  if (error instanceof AppError) {
    setResponseStatus(event, error.status)
    if (error.status === 429) setResponseHeader(event, 'Retry-After', 60)
    return { error: error.message, code: error.code }
  }
  // Details stay in the log; the client gets a stable, harmless message.
  logError('request_failed', error, { method: event.method, path: event.path })
  setResponseStatus(event, 500)
  return { error: 'Something went wrong.', code: 'internal' }
}

// ---------- routes ----------

export interface ApiOptions {
  /** Cache-Control on success (default no-store). */
  cache?: string
  /** Rate-limit bucket: requests per minute per IP, counted per bucket. */
  limit?: { bucket: string; perMinute: (deps: Deps) => number }
}

/** Defines an /api/v1 route: deps injected, errors mapped, security and CORS headers set. */
export function api<T>(fn: (event: H3Event, deps: Deps) => T | Promise<T>, opts: ApiOptions = {}) {
  return defineEventHandler<EventHandlerRequest, Promise<T | ApiError>>(async (event) => {
    setResponseHeader(event, 'X-Content-Type-Options', 'nosniff')
    setResponseHeader(event, 'Referrer-Policy', 'no-referrer')
    setResponseHeader(event, 'Cache-Control', 'no-store')
    try {
      await whenReady()
      const deps = useDeps()
      cors(event, deps)
      if (opts.limit) rateLimit(event, opts.limit.bucket, opts.limit.perMinute(deps), deps.cfg.TRUST_PROXY)
      const result = await fn(event, deps)
      setResponseHeader(event, 'Cache-Control', opts.cache ?? 'no-store')
      return result
    } catch (error) {
      setResponseHeader(event, 'Cache-Control', 'no-store')
      return toApiError(event, error)
    }
  })
}

/** Reports and embeds are public by design: allowed origins may read them (GET only). */
function cors(event: H3Event, deps: Deps): void {
  const origin = getRequestHeader(event, 'origin')
  if (origin && deps.cfg.allowedOrigins.includes(origin)) {
    setResponseHeader(event, 'Access-Control-Allow-Origin', origin)
    setResponseHeader(event, 'Access-Control-Allow-Methods', 'GET')
    setResponseHeader(event, 'Vary', 'Origin')
  }
}

// ---------- input ----------

/** A route parameter, decoded. */
export function param(event: H3Event, name: string): string {
  return decodeURIComponent(event.context.params?.[name] ?? '')
}

/** A single query string value. */
export function query(event: H3Event, name: string): string | undefined {
  const v = getQuery(event)[name]
  return typeof v === 'string' ? v : Array.isArray(v) && typeof v[0] === 'string' ? v[0] : undefined
}

// ---------- rate limit ----------

/**
 * Per-IP sliding-window limiter for routes that cost CoinGecko calls or DB work.
 */
const WINDOW_MS = 60_000
const hits = new Map<string, number[]>()

export function rateLimit(event: H3Event, bucket: string, perMinute: number, trustProxy: boolean): void {
  const now = Date.now()
  const key = `${bucket}:${getRequestIP(event, { xForwardedFor: trustProxy }) ?? 'unknown'}`
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= perMinute) {
    hits.set(key, recent)
    throw tooMany()
  }
  recent.push(now)
  hits.set(key, recent)
  if (hits.size > 5000) {
    for (const [k, times] of hits) if (!times.some((t) => now - t < WINDOW_MS)) hits.delete(k)
  }
}

/** Test helper: forget every rate-limit window. */
export const resetRateLimits = () => hits.clear()
