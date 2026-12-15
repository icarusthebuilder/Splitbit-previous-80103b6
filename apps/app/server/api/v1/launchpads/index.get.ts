import { launchpadLeague } from '../../../lib/api/launchpads.ts'
import { CACHE_PUBLIC } from '../../../lib/api/params.ts'
import { api, query } from '../../../lib/http.ts'

/** League table over 7 (default) or 30 days. */
export default api((event, deps) => launchpadLeague(deps, query(event, 'window') === '30d' ? 30 : 7), { cache: CACHE_PUBLIC })
