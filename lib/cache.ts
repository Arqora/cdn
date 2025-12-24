/**
 * Returns standards-compliant CDN cache headers.
 * Max-age is set to 1 year (31536000 seconds).
 * Immutable directive tells caches that the file will never change.
 */
export const CDN_CACHE_CONTROL = 'public, max-age=31536000, immutable';
