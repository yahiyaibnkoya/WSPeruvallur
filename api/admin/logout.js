import { buildSessionCookie } from '../_lib/auth.js';

export async function POST(request) {
    try {
        const clearCookie = buildSessionCookie('', 0, request);
        return Response.json(
            { ok: true, authenticated: false },
            {
                status: 200,
                headers: {
                    'Set-Cookie': clearCookie
                }
            }
        );
    } catch (error) {
        console.error('POST /api/admin/logout failed:', error);
        return Response.json({ ok: false, error: 'Logout failed.' }, { status: 500 });
    }
}
