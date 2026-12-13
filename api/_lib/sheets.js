function getSheetsConfig() {
    const url = process.env.APPS_SCRIPT_URL?.trim() || '';
    const secret = process.env.APPS_SCRIPT_SECRET?.trim() || '';
    return { url, secret };
}

export function isSheetsConfigured() {
    const { url, secret } = getSheetsConfig();
    return Boolean(url && secret);
}

export async function callAppsScript(action, payload = {}) {
    const { url, secret } = getSheetsConfig();
    if (!url || !secret) {
        const err = new Error('Google Sheets integration is not configured (missing APPS_SCRIPT_URL or APPS_SCRIPT_SECRET).');
        err.statusCode = 503;
        throw err;
    }

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            action,
            secret,
            ...payload
        }),
        redirect: 'follow',
        signal: AbortSignal.timeout(15000)
    });

    const text = await response.text();
    let parsed;
    try {
        parsed = JSON.parse(text);
    } catch {
        console.error('Apps Script returned non-JSON response:', response.status, text.slice(0, 300));
        const err = new Error(
            'Unable to reach Google Apps Script Web App. Ensure it is deployed with access set to "Anyone" and the latest code is published.'
        );
        err.statusCode = 502;
        throw err;
    }

    if (!response.ok || !parsed?.ok) {
        const err = new Error(parsed?.error || `Apps Script error (${response.status})`);
        err.statusCode = parsed?.conflict ? 409 : parsed?.statusCode || (response.ok ? 400 : response.status);
        if (parsed?.conflict) {
            err.conflict = true;
            err.latestRecord = parsed.latestRecord || null;
        }
        throw err;
    }

    return parsed;
}
