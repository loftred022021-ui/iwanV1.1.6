/**
 * Public base URL of the store (no trailing slash).
 * Priority: BASE_URL env -> RENDER_EXTERNAL_URL (set automatically by Render) -> the host of the current request.
 */
function resolveBaseUrl(req) {
    const configured = process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL;
    if (configured) return configured.replace(/\/+$/, '');
    return `${req.protocol}://${req.get('host')}`;
}

module.exports = { resolveBaseUrl };
