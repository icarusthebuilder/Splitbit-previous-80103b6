import { resolve } from 'node:path'
import { createDatabase } from './db/index.ts'
import { buildDeps, type Deps } from './deps.ts'
import { loadEnv } from './env.ts'
import { setBooting, setDeps } from './http.ts'
import { JOBS } from './jobs/index.ts'
import { Scheduler } from './jobs/scheduler.ts'
import { log } from './log.ts'

/**
 * Boot, run once per server process from the Nitro plugin: config → database (migrations) →
 * dependencies → background jobs (the collector, when JOBS_ENABLED). Kept on globalThis so dev
 * hot reloads never start the jobs twice.
 */
interface Running {
  deps: Deps
  scheduler: Scheduler
}
const KEY = Symbol.for('splitbit.running')
const store = globalThis as unknown as { [KEY]?: Promise<Running> }

export function boot(): Promise<Running> {
  store[KEY] ??= (async () => {
    const cfg = loadEnv()
    const database = createDatabase(cfg.DATABASE_URL, cfg.DATABASE_AUTH_TOKEN)
    await database.migrate(process.env.MIGRATIONS_DIR ?? resolve(process.cwd(), 'drizzle'))
    const deps = buildDeps(cfg, database)
    setDeps(deps)
    const scheduler = new Scheduler(deps, JOBS)
    scheduler.start()
    log('ready', { plan: cfg.COINGECKO_PLAN, jobs: cfg.JOBS_ENABLED, coingecko: Boolean(deps.coingecko) })
    return { deps, scheduler }
  })()
  setBooting(store[KEY])
  // A previous module instance (dev reload) may hold the deps: re-bind them to this instance.
  void store[KEY].then((r) => setDeps(r.deps))
  return store[KEY]
}

export async function shutdown(): Promise<void> {
  const running = await store[KEY]?.catch(() => undefined)
  if (!running) return
  await running.scheduler.stop()
  running.deps.database.close()
  delete store[KEY]
}
