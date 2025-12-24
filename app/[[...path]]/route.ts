import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import { getContentType } from '@/lib/content-type';
import { CDN_CACHE_CONTROL } from '@/lib/cache';
import { optimizeImage, OptimizeOptions } from '@/lib/optimizer';
import { isHotlinkAllowed } from '@/lib/security';
import { generateETag, checkIfNoneMatch } from '@/lib/etag';
import { CDN_HEADERS, getPreferredFormat } from '@/lib/headers';
import { isRateLimited, getRateLimitIdentifier } from '@/lib/rate-limit';
import { logRequest } from '@/lib/analytics';

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ path?: string[] }> }
) {
    const startTime = Date.now();
    let statusCode = 200;
    let finalBuffer: Buffer = Buffer.from([]);
    let cached = false;
    let optimized = false;
    let outputFormat: string | undefined;

    try {
        const { path: paramsPath } = await params;
        const searchParams = request.nextUrl.searchParams;

        // Rate Limiting
        const identifier = getRateLimitIdentifier(request);
        const rateLimitResult = isRateLimited(identifier);

        if (rateLimitResult.limited) {
            statusCode = 429;
            const response = new NextResponse('Too Many Requests', {
                status: 429,
                headers: {
                    'Retry-After': Math.ceil((rateLimitResult.resetAt - Date.now()) / 1000).toString(),
                    'X-RateLimit-Limit': '100',
                    'X-RateLimit-Remaining': '0',
                    'X-RateLimit-Reset': rateLimitResult.resetAt.toString(),
                }
            });

            // Log analytics
            logRequest({
                timestamp: startTime,
                path: request.nextUrl.pathname,
                method: request.method,
                statusCode: 429,
                bytes: 0,
                ip: identifier,
                referer: request.headers.get('referer'),
                userAgent: request.headers.get('user-agent'),
                cached: false,
                optimized: false,
            });

            return response;
        }

        // Hotlink Protection
        const referer = request.headers.get('referer');
        if (!isHotlinkAllowed(referer)) {
            statusCode = 403;

            logRequest({
                timestamp: startTime,
                path: request.nextUrl.pathname,
                method: request.method,
                statusCode: 403,
                bytes: 0,
                ip: identifier,
                referer,
                userAgent: request.headers.get('user-agent'),
                cached: false,
                optimized: false,
            });

            return new NextResponse('Forbidden: Hotlink Protection', { status: 403 });
        }

        // Handle root path or empty path
        if (!paramsPath || paramsPath.length === 0) {
            statusCode = 404;

            logRequest({
                timestamp: startTime,
                path: request.nextUrl.pathname,
                method: request.method,
                statusCode: 404,
                bytes: 0,
                ip: identifier,
                referer,
                userAgent: request.headers.get('user-agent'),
                cached: false,
                optimized: false,
            });

            return new NextResponse('Not Found', { status: 404 });
        }

        // Construct the absolute path to the requested asset
        const assetsDir = path.join(process.cwd(), 'assets');
        const requestedPath = path.join(assetsDir, ...paramsPath);

        // SECURITY: Prevent path traversal attacks
        if (!requestedPath.startsWith(assetsDir)) {
            statusCode = 403;

            logRequest({
                timestamp: startTime,
                path: request.nextUrl.pathname,
                method: request.method,
                statusCode: 403,
                bytes: 0,
                ip: identifier,
                referer,
                userAgent: request.headers.get('user-agent'),
                cached: false,
                optimized: false,
            });

            return new NextResponse('Forbidden', { status: 403 });
        }

        // Check if file exists
        if (!fs.existsSync(requestedPath)) {
            statusCode = 404;

            logRequest({
                timestamp: startTime,
                path: request.nextUrl.pathname,
                method: request.method,
                statusCode: 404,
                bytes: 0,
                ip: identifier,
                referer,
                userAgent: request.headers.get('user-agent'),
                cached: false,
                optimized: false,
            });

            return new NextResponse('Not Found', { status: 404 });
        }

        const stats = fs.statSync(requestedPath);
        if (stats.isDirectory()) {
            statusCode = 404;

            logRequest({
                timestamp: startTime,
                path: request.nextUrl.pathname,
                method: request.method,
                statusCode: 404,
                bytes: 0,
                ip: identifier,
                referer,
                userAgent: request.headers.get('user-agent'),
                cached: false,
                optimized: false,
            });

            return new NextResponse('Not Found', { status: 404 });
        }

        const unoptimizedBuffer = fs.readFileSync(requestedPath);
        finalBuffer = unoptimizedBuffer;
        let contentType = getContentType(requestedPath);

        // Image Optimization Logic
        const w = searchParams.get('w');
        const q = searchParams.get('q');
        let fmt = searchParams.get('format');

        const isOptimizable = contentType.startsWith('image/') && !contentType.includes('svg');

        // Auto-detect format from Accept header if not explicitly specified
        if (isOptimizable && !fmt) {
            const acceptHeader = request.headers.get('accept');
            const preferredFormat = getPreferredFormat(acceptHeader);
            if (preferredFormat) {
                fmt = preferredFormat;
            }
        }

        if (isOptimizable && (w || q || fmt)) {
            try {
                const format = (fmt === 'webp' || fmt === 'png' || fmt === 'jpeg' || fmt === 'avif') ? fmt : undefined;

                const options: OptimizeOptions = {
                    width: w ? parseInt(w, 10) : undefined,
                    quality: q ? parseInt(q, 10) : undefined,
                    format: format,
                };

                const optimizedResult = await optimizeImage(unoptimizedBuffer, options);
                finalBuffer = optimizedResult.buffer as any;
                contentType = optimizedResult.contentType;
                optimized = true;
                outputFormat = format;
            } catch (optError) {
                console.error('Optimization failed, serving original:', optError);
            }
        }

        // Generate ETag for the final buffer
        const etag = generateETag(finalBuffer);

        // Check if client already has this version (304 Not Modified)
        if (checkIfNoneMatch(request, etag)) {
            statusCode = 304;
            cached = true;

            logRequest({
                timestamp: startTime,
                path: request.nextUrl.pathname,
                method: request.method,
                statusCode: 304,
                bytes: 0,
                ip: identifier,
                referer,
                userAgent: request.headers.get('user-agent'),
                cached: true,
                optimized,
                format: outputFormat,
            });

            return new NextResponse(null, {
                status: 304,
                headers: {
                    'ETag': etag,
                    'X-RateLimit-Limit': '100',
                    'X-RateLimit-Remaining': rateLimitResult.remaining.toString(),
                    ...CDN_HEADERS,
                },
            });
        }

        // Log successful request
        logRequest({
            timestamp: startTime,
            path: request.nextUrl.pathname,
            method: request.method,
            statusCode: 200,
            bytes: finalBuffer.length,
            ip: identifier,
            referer,
            userAgent: request.headers.get('user-agent'),
            cached: false,
            optimized,
            format: outputFormat,
        });

        // Return the asset with full headers
        return new NextResponse(finalBuffer as any, {
            status: 200,
            headers: {
                'Content-Type': contentType,
                'Content-Length': finalBuffer.length.toString(),
                'Cache-Control': CDN_CACHE_CONTROL,
                'ETag': etag,
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
                'X-RateLimit-Limit': '100',
                'X-RateLimit-Remaining': rateLimitResult.remaining.toString(),
                'X-RateLimit-Reset': rateLimitResult.resetAt.toString(),
                ...CDN_HEADERS,
            },
        });

    } catch (error) {
        console.error('Error serving asset:', error);

        const identifier = getRateLimitIdentifier(request);
        logRequest({
            timestamp: startTime,
            path: request.nextUrl.pathname,
            method: request.method,
            statusCode: 500,
            bytes: 0,
            ip: identifier,
            referer: request.headers.get('referer'),
            userAgent: request.headers.get('user-agent'),
            cached: false,
            optimized: false,
        });

        return new NextResponse('Internal Server Error', { status: 500 });
    }
}
