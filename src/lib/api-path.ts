/**
 * Address of one of this app's own data routes, such as apiPath('/api/price').
 * fetch() does not add basePath, and leaving it off means a detour through the
 * /api rewrite, which can stall for 20 seconds on the dev server.
 * Keep in sync with basePath in next.config.ts.
 */
export const apiPath = (path: `/api/${string}`) => `/demo/dashboard${path}`
