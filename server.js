/**
 * Entry point for iwan server
 */
require('dotenv').config();
const app = require('./src/app');
const config = require('./src/config/database');

const PORT = config.PORT;

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 iwan Server is running on http://0.0.0.0:${PORT}`);
});

// Live-preview hosting only: free hosting tiers put idle services to sleep, which makes the first
// visit slow. A light self-ping every 10 minutes keeps the demo awake. It is active only when
// DEMO_MODE=true and a public URL is known (KEEP_ALIVE_URL, or RENDER_EXTERNAL_URL set by Render).
// Set KEEP_ALIVE=false to disable it. Production stores (DEMO_MODE off) are never affected.
const keepAliveBase = (process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
if (process.env.DEMO_MODE === 'true' && keepAliveBase && process.env.KEEP_ALIVE !== 'false') {
    const keepAliveTimer = setInterval(() => {
        fetch(`${keepAliveBase}/health`).catch(() => {});
    }, 10 * 60 * 1000);
    keepAliveTimer.unref();
}
