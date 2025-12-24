export const ALLOWED_DOMAINS = [
    'arqora.cloud',
    'cdn.arqora.cloud',
    'localhost',
    'localhost:3000',
];

export function isHotlinkAllowed(referer: string | null): boolean {
    // Allow direct access (no referer) - common for browser address bar, curl, etc.
    if (!referer) return true;

    try {
        const url = new URL(referer);

        // Check if the hostname matches allowed domains or is a subdomain
        const isAllowed = ALLOWED_DOMAINS.some(domain =>
            url.hostname === domain ||
            url.hostname.endsWith('.' + domain.replace('www.', ''))
        );

        return isAllowed;

    } catch (e) {
        // Malformed referer
        return false;
    }
}
