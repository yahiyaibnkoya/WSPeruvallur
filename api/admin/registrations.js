import { requireAdmin } from '../_lib/auth.js';
import { callAppsScript, isSheetsConfigured } from '../_lib/sheets.js';
import {
    computeDashboardStats,
    sanitizeText,
    validateRegistrationPayload
} from '../_lib/validation.js';

export async function GET(request) {
    const auth = requireAdmin(request);
    if (!auth.ok) return auth.response;

    if (!isSheetsConfigured()) {
        return Response.json(
            {
                ok: false,
                configured: false,
                error: 'Google Sheets integration is not configured yet (set APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in Vercel Environment Variables).'
            },
            { status: 503 }
        );
    }

    try {
        const result = await callAppsScript('list');
        const registrations = Array.isArray(result.records) ? result.records : [];
        const status = result.status === 'CLOSED' ? 'CLOSED' : 'OPEN';
        const stats = computeDashboardStats(registrations);

        return Response.json({
            ok: true,
            configured: true,
            status,
            stats,
            registrations,
            syncedAt: new Date().toISOString()
        });
    } catch (error) {
        console.error('GET /api/admin/registrations failed:', error);
        return Response.json(
            { ok: false, error: error.message || 'Failed to sync registrations from Google Sheets.' },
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

    const validation = validateRegistrationPayload(body);
    if (!validation.valid) {
        return Response.json(
            { ok: false, error: 'Please correct the highlighted fields.', errors: validation.errors },
            { status: 400 }
        );
    }

    try {
        const result = await callAppsScript('create', {
            record: validation.data
        });

        return Response.json(
            {
                ok: true,
                message: 'Registration added and synced to Google Sheets.',
                registration: result.record
            },
            { status: 201 }
        );
    } catch (error) {
        console.error('POST /api/admin/registrations failed:', error);
        return Response.json(
            { ok: false, error: error.message || 'Failed to create registration.' },
            { status: error.statusCode || 500 }
        );
    }
}

export async function PUT(request) {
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

    const registrationId = sanitizeText(body?.registrationId, 40);
    if (!registrationId) {
        return Response.json({ ok: false, error: 'Registration ID is required.' }, { status: 400 });
    }

    const validation = validateRegistrationPayload(body);
    if (!validation.valid) {
        return Response.json(
            { ok: false, error: 'Please correct the highlighted fields.', errors: validation.errors },
            { status: 400 }
        );
    }

    const expectedVersion =
        body?.version !== undefined && body?.version !== null ? Number(body.version) : null;

    try {
        const result = await callAppsScript('update', {
            registrationId,
            expectedVersion,
            record: validation.data
        });

        return Response.json({
            ok: true,
            message: 'Registration updated and synced to Google Sheets.',
            registration: result.record
        });
    } catch (error) {
        console.error('PUT /api/admin/registrations failed:', error);
        return Response.json(
            {
                ok: false,
                conflict: Boolean(error.conflict),
                latestRecord: error.latestRecord || null,
                error: error.message || 'Failed to update registration.'
            },
            { status: error.statusCode || 500 }
        );
    }
}

export async function DELETE(request) {
    const auth = requireAdmin(request);
    if (!auth.ok) return auth.response;

    if (!isSheetsConfigured()) {
        return Response.json(
            { ok: false, error: 'Google Sheets integration is not configured yet.' },
            { status: 503 }
        );
    }

    let registrationId = '';
    const url = new URL(request.url);
    registrationId = sanitizeText(url.searchParams.get('id'), 40);

    if (!registrationId) {
        try {
            const body = await request.json();
            registrationId = sanitizeText(body?.registrationId, 40);
        } catch {
            // Fall through to missing ID validation
        }
    }

    if (!registrationId) {
        return Response.json({ ok: false, error: 'Registration ID is required.' }, { status: 400 });
    }

    try {
        await callAppsScript('delete', { registrationId });
        return Response.json({
            ok: true,
            message: 'Registration deleted from website and Google Sheets.',
            registrationId
        });
    } catch (error) {
        console.error('DELETE /api/admin/registrations failed:', error);
        return Response.json(
            { ok: false, error: error.message || 'Failed to delete registration.' },
            { status: error.statusCode || 500 }
        );
    }
}
