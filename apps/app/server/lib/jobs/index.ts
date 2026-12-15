import { earlyTradesJob } from './earlyTrades.ts'
import { commitReportsJob, dailyReportJob } from './report.ts'
import { measure24hJob, measure7dJob, smartWalletsJob } from './measure.ts'
import { syncJob } from './sync.ts'
import type { Job } from './types.ts'
import { watcherJob } from './watcher.ts'

/**
 * The daily pipeline (see docs/SPEC.md §9). Each job is idempotent: it
 * picks up whatever is due from the database, so a missed run is caught up by the next one.
 */
export const JOBS: Job[] = [
  watcherJob,
  earlyTradesJob,
  measure24hJob,
  measure7dJob,
  dailyReportJob,
  commitReportsJob,
  smartWalletsJob,
  syncJob,
]
