// Imported from the concrete modules rather than Nuxt's virtual `#imports`:
// `#imports` maps to two different catalogues depending on which generated
// tsconfig project a file is checked under (.nuxt/imports.d.ts for the client
// app, .nuxt/types/nitro-imports.d.ts for Nitro), so a server file picked up by
// the editor's *app* project reports these h3 utils as missing. The module
// specifiers below resolve identically under both projects.
import {
  defineEventHandler,
  getRequestURL,
  proxyRequest,
  setResponseStatus,
} from 'h3'
import { useRuntimeConfig } from 'nitropack/runtime'

/**
 * Same-origin `/api/**` passthrough, used for local development.
 *
 * The backend gates its Better Auth routes on an Origin allowlist and
 * `http://localhost:3000` is not on it, so a browser sign-in from a dev machine
 * is rejected with `403 INVALID_ORIGIN` before credentials are ever checked.
 * Proxying through the Nuxt dev server lets us rewrite `Origin` to a value the
 * backend trusts, and sidesteps CORS for every other endpoint.
 *
 * This handler is inert unless `NUXT_API_PROXY_TARGET` is set, so a deployment
 * that talks to the API directly is unaffected by its presence. To use it, set
 * in `.env`:
 *
 *   NUXT_PUBLIC_API_BASE=/api
 *   NUXT_API_PROXY_TARGET=https://lacartestaging.lazynerdstudios.com/api
 *   NUXT_API_PROXY_ORIGIN=https://lacartestaging.lazynerdstudios.com
 */
export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig()
  const target = config.apiProxyTarget

  if (!target) {
    // Returned as a plain object: h3's createError() has no `body` property
    // (only `data`), so passing one is silently dropped by the serializer.
    setResponseStatus(event, 503)
    return {
      message:
        'API proxy is disabled. Set NUXT_API_PROXY_TARGET in .env to enable the local /api passthrough.',
    }
  }

  // `/api/customer/admin/list?limit=1` -> `<target>/customer/admin/list?limit=1`
  const url = getRequestURL(event)
  const rest = url.pathname.replace(/^\/api\/?/, '/')
  const upstream = `${target.replace(/\/+$/, '')}${rest}${url.search}`

  return proxyRequest(event, upstream, {
    headers: {
      origin: config.apiProxyOrigin || new URL(target).origin,
    },
    // NOTE: streamRequest is deliberately left off. Streaming the request body
    // alongside the forwarded content-length header makes the upstream fetch
    // fail (502 on every POST). Buffering instead costs a little memory on large
    // multipart uploads (product images, customer bulk import), which is an
    // acceptable trade for a development-only proxy. Response streaming is
    // unaffected, so SSE on /tracking/sse/drivers still streams through fine.
  })
})
