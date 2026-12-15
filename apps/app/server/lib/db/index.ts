import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@libsql/client'
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'
import * as schema from './schema.ts'

/**
 * libSQL database: a local file in development (`file:./data/splitbit.db`), Turso in production
 * (`libsql://…` + auth token), `:memory:` in tests.
 */

export type Db = LibSQLDatabase<typeof schema>

export interface Database {
  db: Db
  t: typeof schema
  /** Applies migrations from `dir` (default: the app's drizzle folder next to the sources). */
  migrate(dir?: string): Promise<void>
  ping(): Promise<boolean>
  close(): void
}

// Unbundled (tests, scripts): server/lib/db → apps/app/drizzle. The built server passes its own path.
const defaultMigrations = () => resolve(dirname(fileURLToPath(import.meta.url)), '../../../drizzle')

export function createDatabase(url: string, authToken?: string): Database {
  if (url.startsWith('file:')) {
    const path = url.slice('file:'.length)
    if (path && !path.startsWith(':')) mkdirSync(dirname(resolve(path)), { recursive: true })
  }
  const client = createClient({ url, authToken: authToken || undefined })
  const db = drizzle(client, { schema })
  return {
    db,
    t: schema,
    migrate: async (dir = process.env.MIGRATIONS_DIR ?? defaultMigrations()) => {
      if (url.startsWith('file:')) {
        await client.execute('PRAGMA journal_mode = WAL')
        await client.execute('PRAGMA busy_timeout = 5000')
      }
      await migrate(db, { migrationsFolder: dir })
    },
    ping: async () => {
      try {
        await client.execute('SELECT 1')
        return true
      } catch {
        return false
      }
    },
    close: () => client.close(),
  }
}
