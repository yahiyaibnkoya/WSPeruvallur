import {
    SESSION_TTL_SECONDS,
    buildSessionCookie,
    createSessionToken,
    getAdminSession,
    isAuthConfigured,
    verifyAdminCredentials
} from '../_lib/auth.js';

export async function GET(request) {
    try {
        if (!isAuthConfigured()) {
            return Response.json({
                ok: true,
                configured: false,
                authenticated: false
            });
        }

        const session = getAdminSession(request);
        return Response.json({
            ok: true,
            configured: true,
            authenticated: Boolean(session),
            mobile: session?.sub || null
        });
    } catch (error) {
        console.error('GET /api/admin/login failed:', error);
        return Response.json({ ok: false, authenticated: false }, { status: 500 });
    }
}

export async function POST(request) {
    let body;
    try {
        body = await request.json();
    } catch {
        return Response.json({ ok: false, error: 'Invalid request body.' }, { status: 400 });
    }

    try {
        const mobile = String(body?.mobile ?? '').trim();
        const pin = String(body?.pin ?? '').trim();

        if (!mobile || !pin) {
            return Response.json(
                { ok: false, error: 'Mobile number and PIN are required.' },
                { status: 400 }
            );
        }

        const verification = verifyAdminCredentials(mobile, pin);
        if (verification.misconfigured) {
            return Response.json(
                { ok: false, error: 'Admin authentication is not configured on the server.' },
                { status: 503 }
            );
        }

        if (!verification.ok) {
            return Response.json(
                { ok: false, error: 'Invalid mobile number or PIN.' },
                { status: 401 }
            );
        }

        const token = createSessionToken(mobile);
        const cookieHeader = buildSessionCookie(token, SESSION_TTL_SECONDS, request);

        return Response.json(
            {
                ok: true,
                authenticated: true
            },
            {
                status: 200,
                headers: {
                    'Set-Cookie': cookieHeader
                }
            }
        );
    } catch (error) {
        console.error('POST /api/admin/login failed:', error);
        return Response.json({ ok: false, error: 'Login failed. Please try again.' }, { status: 500 });
    }
}
