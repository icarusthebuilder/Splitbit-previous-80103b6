import { CACHE_PUBLIC, intQuery } from '../../../lib/api/params.ts'
import { listReports } from '../../../lib/api/reports.ts'
import { api, query } from '../../../lib/http.ts'

export default api((event, deps) => listReports(deps, intQuery(query(event, 'limit'), 30, 1, 365)), { cache: CACHE_PUBLIC })
