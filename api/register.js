import { callAppsScript, isSheetsConfigured } from './_lib/sheets.js';
import { validateRegistrationPayload } from './_lib/validation.js';

export async function POST(request) {
    if (!isSheetsConfigured()) {
        return Response.json(
            { ok: false, error: 'Registration backend is not configured yet. Please contact the administrator.' },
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
            {
                ok: false,
                error: 'Please correct the highlighted fields.',
                errors: validation.errors
            },
            { status: 400 }
        );
    }

    try {
        const result = await callAppsScript('register', {
            record: validation.data
        });

        return Response.json(
            {
                ok: true,
                message: 'Registration completed successfully!',
                registration: result.record
            },
            { status: 201 }
        );
    } catch (error) {
        console.error('POST /api/register failed:', error);
        const status = error.statusCode || 500;
        return Response.json(
            {
                ok: false,
                closed: status === 403,
                error: error.message || 'Unable to complete registration. Please try again.'
            },
            { status }
        );
    }
}
