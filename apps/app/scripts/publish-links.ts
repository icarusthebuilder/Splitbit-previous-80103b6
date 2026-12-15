import type { Report } from '@splitbit/shared'
import { eq, and, isNull } from 'drizzle-orm'
import { createDatabase } from '../server/lib/db/index.ts'
import { loadEnv } from '../server/lib/env.ts'
import { hasLocalLinks, reportHash } from '../server/lib/jobs/report.ts'

const cfg = loadEnv()
const origin = new URL(cfg.PUBLIC_URL)
if (origin.protocol !== 'https:' || origin.origin !== cfg.PUBLIC_URL || cfg.MEMO_ENABLED) {
  throw new Error('Set a canonical HTTPS origin and disable Memo before updating links')
}
const database = createDatabase(cfg.DATABASE_URL, cfg.DATABASE_AUTH_TOKEN)
const { db, t } = database
try {
  const pending = await db.select().from(t.reports).where(isNull(t.reports.commitTx))
  const changes = pending.filter(row => hasLocalLinks(row.json)).map(row => {
    const { commit, ...body } = JSON.parse(row.json) as Report
    if (commit.tx || commit.hash !== row.hash || reportHash(body) !== row.hash || body.date !== row.date) {
      throw new Error('Report integrity check failed')
    }
    const oldLink = `http://localhost:5173/r/${row.date}`
    const newLink = `${origin.origin}/r/${row.date}`
    body.thread = body.thread.map(line => line.replaceAll(oldLink, newLink))
    const hash = reportHash(body)
    const json = JSON.stringify({ ...body, commit: { ...commit, hash } })
    if (hasLocalLinks(json) || !json.includes(newLink) || hash === row.hash) {
      throw new Error('Unexpected report link')
    }
    return { row, hash, json }
  })
  if (process.argv.includes('--apply')) {
    await db.transaction(async tx => {
      for (const { row, hash, json } of changes) {
        const updated = await tx.update(t.reports).set({ hash, json }).where(and(
          eq(t.reports.date, row.date), eq(t.reports.hash, row.hash), isNull(t.reports.commitTx),
        )).returning({ date: t.reports.date })
        if (!updated.length) throw new Error('Report changed during migration')
      }
    })
  }
  console.log('Canonical report links', changes.length)
} finally {
  database.close()
}
