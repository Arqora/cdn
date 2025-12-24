import crypto from 'crypto';

/**
 * Generate an ETag from a buffer.
 * Uses MD5 hash for simplicity (standard for ETags).
 */
export function generateETag(buffer: Buffer): string {
    return `"${crypto.createHash('md5').update(buffer).digest('hex')}"`;
}

/**
 * Check if the request's If-None-Match header matches the current ETag.
 * Returns true if they match (meaning content hasn't changed).
 */
export function checkIfNoneMatch(request: Request, etag: string): boolean {
    const ifNoneMatch = request.headers.get('if-none-match');
    return ifNoneMatch === etag;
}
