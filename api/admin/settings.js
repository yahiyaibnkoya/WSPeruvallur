import { requireAdmin } from '../_lib/auth.js';
import { callAppsScript, isSheetsConfigured } from '../_lib/sheets.js';

export async function GET(request) {
    const auth = requireAdmin(request);
    if (!auth.ok) return auth.response;

    if (!isSheetsConfigured()) {
        return Response.json(
            { ok: false, error: 'Google Sheets integration is not configured yet.' },
            { status: 503 }
        );
    }

    try {
        const result = await callAppsScript('getStatus');
        return Response.json({
            ok: true,
            status: result.status === 'CLOSED' ? 'CLOSED' : 'OPEN'
        });
    } catch (error) {
        console.error('GET /api/admin/settings failed:', error);
        return Response.json(
            { ok: false, error: error.message || 'Failed to fetch registration settings.' },
            { status: error.statusCode || 500 }
        );
    }
}

export async function POST(request) {
    const auth = requireAdmin(request);
    if (!auth.ok) return auth.response;

    if (!isSheetsConfigured()) {
        return Response.json(
            { ok: false, error: 'Google Sheets integration is not configured yet.' },
            { status: 503 }
        );
    }

    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ ok: false, error: 'Invalid request body.' }, { status: 400 });
    }

    const nextStatus = String(body?.status ?? '').toUpperCase().trim();
    if (nextStatus !== 'OPEN' && nextStatus !== 'CLOSED') {
        return Response.json(
            { ok: false, error: 'Status must be OPEN or CLOSED.' },
            { status: 400 }
        );
    }

    try {
        const result = await callAppsScript('setStatus', { status: nextStatus });
        return Response.json({
            ok: true,
            status: result.status === 'CLOSED' ? 'CLOSED' : 'OPEN',
            message: `Registrations are now ${result.status}.`
        });
    } catch (error) {
        console.error('POST /api/admin/settings failed:', error);
        return Response.json(
            { ok: false, error: error.message || 'Failed to update registration status.' },
            { status: error.statusCode || 500 }
        );
    }
}
