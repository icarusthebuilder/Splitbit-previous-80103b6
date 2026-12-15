import { launchpadHistory } from '../../../lib/api/launchpads.ts'
import { CACHE_PUBLIC, intQuery } from '../../../lib/api/params.ts'
import { api, param, query } from '../../../lib/http.ts'

export default api((event, deps) => launchpadHistory(deps, param(event, 'id'), intQuery(query(event, 'days'), 30, 1, 90)), { cache: CACHE_PUBLIC })
