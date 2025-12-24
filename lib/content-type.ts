/**
 * Maps file extensions to their corresponding MIME types.
 * Used to ensure browsers interpret the assets correctly.
 */
export function getContentType(filename: string): string {
    const ext = filename.split('.').pop()?.toLowerCase();

    switch (ext) {
        case 'png':
            return 'image/png';
        case 'jpg':
        case 'jpeg':
            return 'image/jpeg';
        case 'webp':
            return 'image/webp';
        case 'svg':
            return 'image/svg+xml';
        case 'gif':
            return 'image/gif';
        default:
            return 'application/octet-stream';
    }
}
