import { setResponseHeader } from 'h3'
import { downloadAs, reportCard } from '../../../lib/api/og.ts'
import { dateParam } from '../../../lib/api/params.ts'
import { api, param } from '../../../lib/http.ts'

/** Share card of a report (1200×630 PNG): /og/YYYY-MM-DD.png or /og/latest.png. `?download=1` saves it as a file. */
export default api(
  async (event, deps) => {
    const name = param(event, 'file').replace(/\.png$/, '')
    const png = await reportCard(deps, name === 'latest' ? name : dateParam(name))
    setResponseHeader(event, 'Content-Type', 'image/png')
    downloadAs(event, `splitbit-${name}.png`)
    return png
  },
  { cache: 'public, max-age=3600' },
)
