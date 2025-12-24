import sharp from 'sharp';

export type OptimizeOptions = {
    width?: number;
    quality?: number;
    format?: 'webp' | 'png' | 'jpeg' | 'avif' | 'svg'; // svg is usually just passed through but sharp can handle it
};

export async function optimizeImage(buffer: Buffer, options: OptimizeOptions): Promise<{ buffer: Buffer; contentType: string }> {
    let pipeline = sharp(buffer);

    // Resize if width is provided
    if (options.width) {
        pipeline = pipeline.resize({ width: options.width, withoutEnlargement: true });
    }

    // Determine output format
    // Default to original format if not specified, but we can't easily know strictly "original" without metadata check.
    // Instead, if no format is requested, we stick to input usually, but sharp needs explicit toFormat for options usually.
    // Actually, let's keep it simple: if format provided -> convert. If not -> just optimize with standard settings if quality provided.

    // We need to know metadata to default correctly but let's assume if format is NOT passed, we respect the buffer's signature
    // BUT `sharp` pipelines need an output format to apply quality usually.

    const metadata = await sharp(buffer).metadata();
    const format = options.format || (metadata.format as keyof sharp.FormatEnum) || 'jpeg';

    // Apply transformations
    switch (format) {
        case 'webp':
            pipeline = pipeline.webp({ quality: options.quality || 80 });
            break;
        case 'png':
            pipeline = pipeline.png({ quality: options.quality || 80, compressionLevel: 8 });
            break;
        case 'jpeg':
        case 'jpg' as any:
            pipeline = pipeline.jpeg({ quality: options.quality || 80, mozjpeg: true });
            break;
        case 'avif':
            pipeline = pipeline.avif({ quality: options.quality || 75 });
            break;
        default:
            // For other formats (like svg, gif), we might just return original if specific optimization isn't supported easily generically
            // or just pass through if we didn't transform anything.
            if (!options.width && !options.quality && !options.format) {
                return { buffer, contentType: `image/${format}` };
            }
    }

    const optimizedBuffer = await pipeline.toBuffer();

    // Map sharp format to content-type
    const contentTypes: Record<string, string> = {
        webp: 'image/webp',
        png: 'image/png',
        jpeg: 'image/jpeg',
        jpg: 'image/jpeg',
        avif: 'image/avif',
        svg: 'image/svg+xml',
        gif: 'image/gif'
    };

    return {
        buffer: optimizedBuffer,
        contentType: contentTypes[format] || 'application/octet-stream'
    };
}
