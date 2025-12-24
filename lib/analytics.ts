/**
 * Analytics tracking for CDN requests.
 * Tracks requests, bandwidth, and top assets.
 */

export interface RequestLog {
    timestamp: number;
    path: string;
    method: string;
    statusCode: number;
    bytes: number;
    ip: string;
    referer: string | null;
    userAgent: string | null;
    cached: boolean; // Whether it was a 304 response
    optimized: boolean; // Whether image optimization was applied
    format?: string; // Output format if optimized
}

// In-memory analytics store (for development)
// In production, you'd send this to Vercel Analytics, Tinybird, or PostHog
const analyticsStore: RequestLog[] = [];

// Keep only last 1000 requests to prevent memory issues
const MAX_LOGS = 1000;

/**
 * Log a CDN request for analytics.
 */
export function logRequest(log: RequestLog): void {
    analyticsStore.push(log);

    // Keep store size manageable
    if (analyticsStore.length > MAX_LOGS) {
        analyticsStore.shift();
    }

    // In production, send to analytics service:
    // await fetch('https://analytics-endpoint.com/log', {
    //   method: 'POST',
    //   body: JSON.stringify(log),
    // });
}

/**
 * Get analytics summary for the last N minutes.
 */
export function getAnalyticsSummary(minutesAgo: number = 60): {
    totalRequests: number;
    totalBytes: number;
    cacheHitRate: number;
    topAssets: Array<{ path: string; requests: number }>;
    statusCodes: Record<number, number>;
} {
    const cutoff = Date.now() - minutesAgo * 60 * 1000;
    const recentLogs = analyticsStore.filter(log => log.timestamp > cutoff);

    const statusCodes: Record<number, number> = {};
    const assetCounts: Record<string, number> = {};
    let totalBytes = 0;
    let cachedRequests = 0;

    for (const log of recentLogs) {
        statusCodes[log.statusCode] = (statusCodes[log.statusCode] || 0) + 1;
        assetCounts[log.path] = (assetCounts[log.path] || 0) + 1;
        totalBytes += log.bytes;
        if (log.cached) cachedRequests++;
    }

    const topAssets = Object.entries(assetCounts)
        .map(([path, requests]) => ({ path, requests }))
        .sort((a, b) => b.requests - a.requests)
        .slice(0, 10);

    const cacheHitRate = recentLogs.length > 0
        ? (cachedRequests / recentLogs.length) * 100
        : 0;

    return {
        totalRequests: recentLogs.length,
        totalBytes,
        cacheHitRate,
        topAssets,
        statusCodes,
    };
}

/**
 * Format bytes to human-readable string.
 */
export function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
}
