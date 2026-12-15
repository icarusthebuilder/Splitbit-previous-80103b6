import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { resolve } from 'node:path'
import { createDatabase } from '../server/lib/db/index.ts'
import { buildDeps } from '../server/lib/deps.ts'
import { loadEnv } from '../server/lib/env.ts'
import { runEarlyTrades } from '../server/lib/jobs/earlyTrades.ts'
import { runMeasure24h } from '../server/lib/jobs/measure.ts'
import { runDailyReport } from '../server/lib/jobs/report.ts'
import { runWatcher } from '../server/lib/jobs/watcher.ts'
import { mockLaunch } from './mock-coingecko.ts'

const day = 86400000
const midnight = Date.parse(new Date().toISOString().slice(0, 10))
mkdirSync('data', { recursive: true })
const directory = mkdtempSync('data/mock-').replaceAll('\\', '/')
const databaseUrl = 'file:./' + directory + '/preview.db'
const publicUrl = 'http://127.0.0.1:5173'
const database = createDatabase(databaseUrl)
const deps = buildDeps(loadEnv({ DATABASE_URL: databaseUrl, PUBLIC_URL: publicUrl }), database)

try {
  await database.migrate()
  for (let daysAgo = 8; daysAgo >= 2; daysAgo--) {
    const cohort = midnight - daysAgo * day
    for (let index = 0; index < 10; index++) {
      const launch = cohort + index * 3600000
      const mockDeps = { ...deps, coingecko: mockLaunch(new Date(launch), index).client }
      await runWatcher(mockDeps, new Date(launch))
      for (const minutes of [2, 10, 30]) {
        const capture = await runEarlyTrades(mockDeps, new Date(launch + minutes * 60000))
        if (!capture.trades) throw new Error('Mock trades were not captured')
      }
      const measurement = await runMeasure24h(mockDeps, new Date(launch + day))
      if (!('measured' in measurement) || measurement.measured !== 1) {
        throw new Error('Mock launch was not measured')
      }
    }
    const report = await runDailyReport(deps, { now: new Date(cohort + 2 * day) })
    if (report.tokens !== 10) throw new Error('Mock report is incomplete')
  }
} finally {
  database.close()
}

const cli = resolve('../../node_modules/@nuxt/cli/bin/nuxi.mjs')
const server = spawn(process.execPath, [cli, 'dev', '--host', '127.0.0.1', '--port', '5173'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: databaseUrl, PUBLIC_URL: publicUrl, JOBS_ENABLED: 'false',
    VITE_API_BASE: '/api/v1', VITE_MOCK_PREVIEW: 'true', NUXT_BUILD_DIR: resolve(directory, '.nuxt') },
})
server.on('exit', (code) => { process.exitCode = code ?? 1 })
