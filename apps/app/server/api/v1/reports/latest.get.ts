import { CACHE_PUBLIC } from '../../../lib/api/params.ts'
import { loadReport } from '../../../lib/api/reports.ts'
import { api } from '../../../lib/http.ts'

export default api((_event, deps) => loadReport(deps), { cache: CACHE_PUBLIC })
