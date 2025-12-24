import { NextRequest, NextResponse } from 'next/server';
import { getAnalyticsSummary, formatBytes } from '@/lib/analytics';

export async function GET(request: NextRequest) {
    try {
        // Optional: Add authentication here to protect this endpoint
        // const authHeader = request.headers.get('authorization');
        // if (authHeader !== `Bearer ${process.env.ANALYTICS_SECRET}`) {
        //   return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        // }

        const searchParams = request.nextUrl.searchParams;
        const minutes = parseInt(searchParams.get('minutes') || '60', 10);

        const summary = getAnalyticsSummary(minutes);

        return NextResponse.json({
            period: `Last ${minutes} minutes`,
            metrics: {
                totalRequests: summary.totalRequests,
                totalBandwidth: formatBytes(summary.totalBytes),
                totalBandwidthBytes: summary.totalBytes,
                cacheHitRate: `${summary.cacheHitRate.toFixed(2)}%`,
                cacheHitRateRaw: summary.cacheHitRate,
            },
            topAssets: summary.topAssets,
            statusCodes: summary.statusCodes,
        }, {
            headers: {
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                'Content-Type': 'application/json',
            },
        });
    } catch (error) {
        console.error('Analytics error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch analytics' },
            { status: 500 }
        );
    }
}
