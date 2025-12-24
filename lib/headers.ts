/**
 * CDN-grade response headers
 */
export const CDN_HEADERS = {
    'X-CDN-Provider': 'Arqora-CDN',
    'X-CDN-Version': '1.0.0',
    'X-Frame-Options': 'SAMEORIGIN',
    'X-Content-Type-Options': 'nosniff',
} as const;

/**
 * Check if the request wants a specific image format via Accept header
 */
export function getPreferredFormat(acceptHeader: string | null): 'webp' | 'avif' | null {
    if (!acceptHeader) return null;

    // Modern browsers send Accept: image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8
    // Prioritize avif > webp
    if (acceptHeader.includes('image/avif')) return 'avif';
    if (acceptHeader.includes('image/webp')) return 'webp';

    return null;
}
