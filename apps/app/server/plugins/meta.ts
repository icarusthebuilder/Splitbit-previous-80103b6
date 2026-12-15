/// <reference types="@nuxt/nitro-server/augments" />
import { getRequestURL } from 'h3'
import { defineNitroPlugin } from 'nitropack/runtime'
import { useDeps, whenReady } from '../lib/http.ts'
import { logError } from '../lib/log.ts'
import { metaTags, pageMeta, titleTag } from '../lib/meta.ts'

/** Adds the page's link-preview tags (see lib/meta.ts) to the SPA shell as it is served. */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('render:html', async (html, { event }) => {
    try {
      await whenReady()
      const url = getRequestURL(event)
      const meta = await pageMeta(useDeps(), url.pathname, url.searchParams)
      if (!meta) return
      html.head = html.head.map((chunk) => chunk.replace(/<title>[\s\S]*?<\/title>/, titleTag(meta.title)))
      html.head.push(metaTags(meta))
    } catch (error) {
      logError('page_meta_failed', error)
    }
  })
})
