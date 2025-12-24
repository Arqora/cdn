/**
 * Simple in-memory rate limiter with sliding window algorithm.
 * For production with Edge Config, see the alternative implementation below.
 */

interface RateLimitStore {
    [key: string]: number[];
}

const store: RateLimitStore = {};

export interface RateLimitConfig {
    /** Maximum requests allowed in the time window */
    limit: number;
    /** Time window in milliseconds */
    windowMs: number;
}

const DEFAULT_CONFIG: RateLimitConfig = {
    limit: 100, // 100 requests
    windowMs: 60 * 1000, // per minute
};

/**
 * Check if a request should be rate limited.
 * Returns true if the request should be blocked.
 */
export function isRateLimited(
    identifier: string,
    config: RateLimitConfig = DEFAULT_CONFIG
): { limited: boolean; remaining: number; resetAt: number } {
    const now = Date.now();
    const windowStart = now - config.windowMs;

    // Initialize or clean up old requests
    if (!store[identifier]) {
        store[identifier] = [];
    }

    // Remove requests outside the current window
    store[identifier] = store[identifier].filter(timestamp => timestamp > windowStart);

    const currentCount = store[identifier].length;
    const remaining = Math.max(0, config.limit - currentCount - 1);
    const resetAt = now + config.windowMs;

    if (currentCount >= config.limit) {
        return {
            limited: true,
            remaining: 0,
            resetAt,
        };
    }

    // Add current request
    store[identifier].push(now);

    return {
        limited: false,
        remaining,
        resetAt,
    };
}

/**
 * Cleanup function to prevent memory leaks.
 * Call this periodically (e.g., every 5 minutes).
 */
export function cleanupRateLimitStore() {
    const now = Date.now();
    const maxAge = 5 * 60 * 1000; // 5 minutes

    for (const key in store) {
        store[key] = store[key].filter(timestamp => now - timestamp < maxAge);
        if (store[key].length === 0) {
            delete store[key];
        }
    }
}

// Auto-cleanup every 5 minutes
if (typeof setInterval !== 'undefined') {
    setInterval(cleanupRateLimitStore, 5 * 60 * 1000);
}

/**
 * Get rate limit identifier from request.
 * Uses IP address, falling back to a generic identifier.
 */
export function getRateLimitIdentifier(request: Request): string {
    // Try to get real IP from various headers (Vercel sets these)
    const forwardedFor = request.headers.get('x-forwarded-for');
    const realIp = request.headers.get('x-real-ip');

    if (forwardedFor) {
        // x-forwarded-for can be a comma-separated list, take the first one
        return forwardedFor.split(',')[0].trim();
    }

    if (realIp) {
        return realIp;
    }

    // Fallback for local development
    return 'unknown';
}
