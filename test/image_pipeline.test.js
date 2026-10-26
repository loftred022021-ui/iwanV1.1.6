const { describe, test, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const app = require('../src/app');

describe('Image Pipeline & Responsive Fallbacks', () => {
    let server;
    let baseUrl;

    before(async () => {
        server = http.createServer(app);
        await new Promise(resolve => server.listen(0, resolve));
        const port = server.address().port;
        baseUrl = `http://127.0.0.1:${port}`;
    });

    after(async () => {
        if (server) {
            await new Promise(resolve => server.close(resolve));
        }
    });

    const targetImages = [
        { path: '/images/prod_summer_dress-200.jpg', type: 'image/jpeg' },
        { path: '/images/prod_linen_shirt-200.jpg', type: 'image/jpeg' },
        { path: '/images/prod_cookware-200.jpg', type: 'image/jpeg' },
        { path: '/images/prod_classic_watch-200.jpg', type: 'image/jpeg' },
        { path: '/images/prod_summer_dress-200.webp', type: 'image/webp' },
        { path: '/images/prod_linen_shirt-200.webp', type: 'image/webp' },
        { path: '/images/prod_cookware-200.webp', type: 'image/webp' },
        { path: '/images/prod_classic_watch-200.webp', type: 'image/webp' },
        { path: '/images/prod_summer_dress-400.jpg', type: 'image/jpeg' },
        { path: '/images/prod_summer_dress-800.jpg', type: 'image/jpeg' },
        { path: '/images/prod_summer_dress-150.jpg', type: 'image/jpeg' },
        { path: '/images/prod_summer_dress-150.webp', type: 'image/webp' },
        { path: '/images/product-placeholder.jpg', type: 'image/jpeg' }
    ];

    for (const img of targetImages) {
        test(`GET ${img.path} returns HTTP 200 and Content-Type: ${img.type}`, async () => {
            const res = await fetch(`${baseUrl}${img.path}`);
            assert.strictEqual(res.status, 200, `Expected 200 for ${img.path}, got ${res.status}`);
            const contentType = res.headers.get('content-type') || '';
            assert.ok(contentType.includes(img.type), `Expected content-type to include ${img.type}, got ${contentType}`);
            const buf = await res.arrayBuffer();
            assert.ok(buf.byteLength > 100, `Image body should not be empty, got ${buf.byteLength} bytes`);
        });
    }

    test('Fallback middleware serves closest candidate when nonexistent size variant is requested', async () => {
        const res = await fetch(`${baseUrl}/images/prod_summer_dress-999.jpg`);
        assert.strictEqual(res.status, 200, 'Nonexistent size variant should return 200 via fallback');
        const buf = await res.arrayBuffer();
        assert.ok(buf.byteLength > 100, 'Fallback response should contain image data');
    });

    test('Master product image without size suffix serves the real photo, not the placeholder', async () => {
        const read = async (p) => Buffer.from(await (await fetch(`${baseUrl}${p}`)).arrayBuffer());
        const placeholder = await read('/images/product-placeholder.jpg');
        for (const name of ['prod_camera', 'prod_laptop', 'prod_linen_shirt']) {
            const res = await fetch(`${baseUrl}/images/${name}.webp`);
            assert.strictEqual(res.status, 200);
            const body = Buffer.from(await res.arrayBuffer());
            assert.ok(body.length > 100, `${name}.webp should return image data`);
            assert.ok(!body.equals(placeholder), `${name}.webp must not fall back to the generic placeholder`);
            assert.ok(body.equals(await read(`/images/${name}-800.webp`)), `${name}.webp should serve the 800w variant`);
        }
    });

    test('Fallback middleware serves placeholder when unknown product image is requested', async () => {
        const res = await fetch(`${baseUrl}/images/prod_unknown_nonexistent_item_xyz.jpg`);
        assert.strictEqual(res.status, 200, 'Unknown prod image should fallback to placeholder');
        const contentType = res.headers.get('content-type') || '';
        assert.ok(contentType.includes('image/jpeg'), 'Placeholder should be jpeg');
        const buf = await res.arrayBuffer();
        assert.ok(buf.byteLength > 100, 'Placeholder should contain image data');
    });

    test('All 23 product image bases have complete responsive variants on disk', () => {
        const imagesDir = path.join(__dirname, '..', 'images');
        const files = fs.readdirSync(imagesDir);
        const prodBases = new Set();
        files.forEach(f => {
            const m = f.match(/^(prod_[a-z0-9_]+?)(?:-(?:150|200|400|800))?\.(?:jpg|jpeg|webp|png)$/i);
            if (m) prodBases.add(m[1]);
        });

        assert.ok(prodBases.size >= 23, `Expected at least 23 product bases, found ${prodBases.size}`);

        const requiredVariants = [
            '-150.webp', '-200.webp', '-400.webp', '-800.webp',
            '-150.jpg', '-200.jpg', '-400.jpg', '-800.jpg'
        ];

        for (const base of prodBases) {
            for (const variant of requiredVariants) {
                const variantPath = path.join(imagesDir, `${base}${variant}`);
                assert.ok(fs.existsSync(variantPath), `Missing required variant: ${base}${variant}`);
            }
        }
    });

    test('Migration 021 exists and targets legacy jpg product images', () => {
        const migrationPath = path.join(__dirname, '..', 'database', 'migrations', '021_migrate_legacy_jpg_product_images_to_webp.sql');
        assert.ok(fs.existsSync(migrationPath), 'Migration 021 must exist');
        const sql = fs.readFileSync(migrationPath, 'utf8');
        assert.ok(sql.includes('prod_linen_shirt.webp'), 'Migration must update prod_linen_shirt');
        assert.ok(sql.includes('prod_summer_dress.webp'), 'Migration must update prod_summer_dress');
        assert.ok(sql.includes('prod_classic_watch.webp'), 'Migration must update prod_classic_watch');
        assert.ok(sql.includes('prod_cookware.webp'), 'Migration must update prod_cookware');
    });
});
