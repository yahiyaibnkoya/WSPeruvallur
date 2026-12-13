import { callAppsScript, isSheetsConfigured } from './_lib/sheets.js';

export async function GET() {
    if (!isSheetsConfigured()) {
        return Response.json({
            ok: true,
            configured: false,
            status: 'OPEN',
            message: 'Google Sheets integration is pending configuration.'
        });
    }

    try {
        const result = await callAppsScript('getStatus');
        return Response.json({
            ok: true,
            configured: true,
            status: result.status === 'CLOSED' ? 'CLOSED' : 'OPEN'
        });
    } catch (error) {
        console.error('GET /api/status failed:', error);
        return Response.json(
            {
                ok: false,
                configured: true,
                error: error.message || 'Failed to check registration status.'
            },
            { status: error.statusCode || 500 }
        );
    }
}
