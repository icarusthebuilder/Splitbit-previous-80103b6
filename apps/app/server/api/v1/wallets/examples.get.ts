import { standExamples } from '../../../lib/api/wallets.ts'
import { api } from '../../../lib/http.ts'

/** Wallets from the latest report to try "Where do I stand?" with. */
export default api((_event, deps) => standExamples(deps), { cache: 'public, max-age=600, s-maxage=3600' })
