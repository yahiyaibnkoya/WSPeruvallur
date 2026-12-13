import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'ws_admin_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

function sha256Buffer(value) {
    return crypto.createHash('sha256').update(String(value ?? ''), 'utf8').digest();
}

function timingSafeMatch(a, b) {
    return crypto.timingSafeEqual(sha256Buffer(a), sha256Buffer(b));
}

function getAuthConfig() {
    const mobile = process.env.ADMIN_MOBILE?.trim() || '';
    const pin = process.env.ADMIN_PIN?.trim() || '';
    const secret = process.env.SESSION_SECRET?.trim() || '';
    return { mobile, pin, secret };
}

export function isAuthConfigured() {
    const { mobile, pin, secret } = getAuthConfig();
    return Boolean(mobile && pin && secret);
}

export function verifyAdminCredentials(inputMobile, inputPin) {
    const { mobile, pin, secret } = getAuthConfig();
    if (!mobile || !pin || !secret) {
        return { ok: false, misconfigured: true };
    }

    const normalizedInputMobile = String(inputMobile ?? '').replace(/\D/g, '');
    const normalizedExpectedMobile = mobile.replace(/\D/g, '');

    // Allow either exact 10-digit match or 91-prefixed international match
    const mobileMatches =
        normalizedInputMobile.length > 0 &&
        (timingSafeMatch(normalizedInputMobile, normalizedExpectedMobile) ||
            timingSafeMatch(normalizedInputMobile, `91${normalizedExpectedMobile}`));

    const pinMatches =
        String(inputPin ?? '').trim().length > 0 &&
        timingSafeMatch(String(inputPin ?? '').trim(), pin);

    return { ok: mobileMatches && pinMatches, misconfigured: false };
}

export function createSessionToken(mobile) {
    const { secret } = getAuthConfig();
    const now = Date.now();
    const payload = {
        sub: String(mobile).replace(/\D/g, ''),
        role: 'admin',
        iat: now,
        exp: now + SESSION_TTL_SECONDS * 1000
    };
    const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const signature = crypto
        .createHmac('sha256', secret)
        .update(payloadB64)
        .digest('base64url');
    return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token) {
    const { secret } = getAuthConfig();
    if (!secret || !token || typeof token !== 'string') return null;

    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return null;

    const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(payloadB64)
        .digest('base64url');

    const sigBuf = Buffer.from(sigB64);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return null;
    }

    try {
        const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
        if (!parsed || typeof parsed.exp !== 'number' || Date.now() >= parsed.exp) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

export function parseCookies(request) {
    const cookieHeader = request.headers.get('cookie') || '';
    const cookies = {};
    for (const chunk of cookieHeader.split(';')) {
        const idx = chunk.indexOf('=');
        if (idx === -1) continue;
        const key = chunk.slice(0, idx).trim();
        const val = chunk.slice(idx + 1).trim();
        if (key) {
            try {
                cookies[key] = decodeURIComponent(val);
            } catch {
                cookies[key] = val;
            }
        }
    }
    return cookies;
}

export function getAdminSession(request) {
    const cookies = parseCookies(request);
    const token = cookies[SESSION_COOKIE_NAME];
    return verifySessionToken(token);
}

export function buildSessionCookie(token, maxAgeSeconds, request) {
    const proto = request.headers.get('x-forwarded-proto') || (request.url.startsWith('https://') ? 'https' : 'http');
    const secureFlag = proto === 'https' ? '; Secure' : '';
    return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secureFlag}`;
}

export function requireAdmin(request) {
    if (!isAuthConfigured()) {
        return {
            ok: false,
            response: Response.json(
                { ok: false, error: 'Admin authentication is not configured on the server.' },
                { status: 503 }
            )
        };
    }

    const session = getAdminSession(request);
    if (!session) {
        return {
            ok: false,
            response: Response.json(
                { ok: false, error: 'Unauthorized. Please log in to continue.' },
                { status: 401 }
            )
        };
    }

    return { ok: true, session };
}

export { SESSION_TTL_SECONDS };
