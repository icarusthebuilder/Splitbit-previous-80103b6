import { CACHE_PUBLIC, dateParam } from '../../../lib/api/params.ts'
import { loadReport } from '../../../lib/api/reports.ts'
import { api, param } from '../../../lib/http.ts'

export default api((event, deps) => loadReport(deps, dateParam(param(event, 'date'))), { cache: CACHE_PUBLIC })
