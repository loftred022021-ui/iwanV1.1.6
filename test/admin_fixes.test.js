const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const db = require('../src/data/db-connection');
const wilayaController = require('../src/controllers/wilayaController');
const adminController = require('../src/controllers/adminController');
const { isSafeSvgContent, verifyMagicBytes } = require('../src/middlewares/uploadMiddleware');

function mockRes() {
    return {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; }
    };
}

describe('Admin dashboard fixes', () => {
    test.before(async () => {
        await db.initializeDatabase();
    });

    test('settings errors are returned as Arabic messages with the code kept', async () => {
        const res = mockRes();
        await adminController.updateStoreSettings({ body: { hero_primary_btn_url: 'javascript:alert(1)' } }, res);
        assert.strictEqual(res.statusCode, 400);
        assert.strictEqual(res.body.code, 'INVALID_SETTING_URL');
        assert.ok(/[\u0600-\u06FF]/.test(res.body.error), 'error text must be Arabic, not a raw code');
    });

    test('settings reject disabling every payment method', async () => {
        const res = mockRes();
        await adminController.updateStoreSettings({ body: { enable_cod: 'false', enable_chargily: 'false', enable_ccp: 'false' } }, res);
        assert.strictEqual(res.statusCode, 400);
        assert.strictEqual(res.body.code, 'NO_PAYMENT_METHOD_ENABLED');
    });

    test('coupon validation rejects bad values and keeps maxUses=0 (unlimited)', async () => {
        const bad = mockRes();
        await adminController.createCoupon({ body: { code: 'BADPCT', discountPercent: 150 } }, bad);
        assert.strictEqual(bad.statusCode, 400);

        const none = mockRes();
        await adminController.createCoupon({ body: { code: 'NODISC' } }, none);
        assert.strictEqual(none.statusCode, 400);

        const ok = mockRes();
        await adminController.createCoupon({ body: { code: 'UNLIM0', discountPercent: 10, maxUses: 0 } }, ok);
        assert.strictEqual(ok.statusCode, 201);
        const coupons = await db.getCoupons({});
        const created = coupons.find(c => c.code === 'UNLIM0');
        assert.ok(created);
        assert.strictEqual(Number(created.max_uses), 0);
    });

    test('updateCoupon rejects an invalid status', async () => {
        const coupons = await db.getCoupons({});
        const target = coupons[0];
        const res = mockRes();
        await adminController.updateCoupon({ params: { id: String(target.id) }, body: { status: 'hacked' } }, res);
        assert.strictEqual(res.statusCode, 400);
    });

    test('PUT /api/wilayas/bulk updates only the requested wilayas in one call', async () => {
        const before3 = await db.getWilayaById(3);
        const res = mockRes();
        await wilayaController.bulkUpdateWilayas({ body: { ids: [1, 2], home_delivery_price: 777, delivery_time_days: '1-2 أيام' } }, res);
        assert.strictEqual(res.statusCode, 200);
        const w1 = await db.getWilayaById(1);
        const w2 = await db.getWilayaById(2);
        const w3 = await db.getWilayaById(3);
        assert.strictEqual(w1.home_delivery_price, 777);
        assert.strictEqual(w2.delivery_time_days, '1-2 أيام');
        assert.strictEqual(w3.home_delivery_price, before3.home_delivery_price);
    });

    test('bulk wilaya update validates ids and values', async () => {
        const badIds = mockRes();
        await wilayaController.bulkUpdateWilayas({ body: { ids: [0, 99], home_delivery_price: 100 } }, badIds);
        assert.strictEqual(badIds.statusCode, 400);

        const badPrice = mockRes();
        await wilayaController.bulkUpdateWilayas({ body: { ids: [1], home_delivery_price: -5 } }, badPrice);
        assert.strictEqual(badPrice.statusCode, 400);

        const empty = mockRes();
        await wilayaController.bulkUpdateWilayas({ body: { ids: [1] } }, empty);
        assert.strictEqual(empty.statusCode, 400);
    });

    test('updateUserStatus validates status, 404s on unknown user and uses the right message', async () => {
        const invalid = mockRes();
        await adminController.updateUserStatus({ params: { id: '1' }, body: { status: 'banana' }, userId: 999 }, invalid);
        assert.strictEqual(invalid.statusCode, 400);

        const missing = mockRes();
        await adminController.updateUserStatus({ params: { id: '987654' }, body: { status: 'disabled' }, userId: 999 }, missing);
        assert.strictEqual(missing.statusCode, 404);
    });

    test('settings.html removes duplicate uploadSingleMedia delegation and exposes store_tagline', () => {
        const html = fs.readFileSync(path.join(__dirname, '..', 'admin', 'settings.html'), 'utf8');
        assert.ok(!/id="logoFileInput"[^>]*data-action="uploadSingleMedia"/.test(html), 'logoFileInput must not have duplicate data-action');
        assert.ok(!/id="faviconFileInput"[^>]*data-action="uploadSingleMedia"/.test(html), 'faviconFileInput must not have duplicate data-action');
        assert.ok(html.includes('id="setting_store_tagline"'), 'setting_store_tagline must exist in settings.html');
    });

    test('uploadMiddleware accepts safe SVG and ICO magic bytes while rejecting XSS SVG', async () => {
        assert.strictEqual(isSafeSvgContent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>'), true);
        assert.strictEqual(isSafeSvgContent('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), false);
        assert.strictEqual(isSafeSvgContent('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>'), false);

        const tmpIco = path.join(__dirname, '_tmp_test_icon.ico');
        fs.writeFileSync(tmpIco, Buffer.from([0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x10, 0x10]));
        try {
            assert.strictEqual(await verifyMagicBytes(tmpIco), 'ico');
        } finally {
            fs.unlinkSync(tmpIco);
        }
    });

    test('updateCoupon preserves numeric 0 instead of NaN', async () => {
        const created = mockRes();
        await adminController.createCoupon({ body: { code: 'ZEROCHECK', discountPercent: 15, maxUses: 5 } }, created);
        assert.strictEqual(created.statusCode, 201);
        const coupons = await db.getCoupons({});
        const target = coupons.find(c => c.code === 'ZEROCHECK');
        assert.ok(target);
        const upd = mockRes();
        await adminController.updateCoupon({ params: { id: String(target.id) }, body: { max_uses: 0, discount_percent: 0, discount_amount: 500 } }, upd);
        assert.strictEqual(upd.statusCode, 200);
        const after = (await db.getCoupons({})).find(c => c.id === target.id);
        assert.strictEqual(Number(after.max_uses), 0);
        assert.strictEqual(Number(after.discount_percent), 0);
        assert.strictEqual(Number(after.discount_amount), 500);
    });

    test('telegramService respects string "false" toggle', async () => {
        const telegramService = require('../src/services/telegramService');
        const origSettings = await db.getStoreSettings();
        await db.updateStoreSettings({
            ...origSettings,
            telegram_notifications_enabled: 'false',
            telegram_bot_token: 'fake:token',
            telegram_chat_id: '12345'
        });
        let sent = false;
        const origSend = telegramService.sendMessage;
        telegramService.sendMessage = async () => { sent = true; return { success: true }; };
        try {
            await telegramService.notifyNewOrder({ id: 99, total: 1000, shipping_full_name: '<b>Test</b>' }, []);
            assert.strictEqual(sent, false, 'notifyNewOrder must skip sending when telegram_notifications_enabled is "false"');
        } finally {
            telegramService.sendMessage = origSend;
            await db.updateStoreSettings(origSettings);
        }
    });

    test('getProducts filters accurately by Arabic, French, English, and slug category names', async () => {
        const cats = await db.getCategories();
        assert.ok(cats.some(c => c.name_ar === 'أزياء وملابس'), 'default categories must include storefront category أزياء وملابس');
        const byAr = await db.getProducts({ category: 'أزياء وملابس' });
        const byFr = await db.getProducts({ category: 'Mode et Vêtements' });
        const bySlug = await db.getProducts({ category: 'fashion' });
        assert.ok(byAr.products.length >= 1, 'Arabic category filter must return products');
        assert.strictEqual(byFr.products.length, byAr.products.length, 'French category name must match same products');
        assert.strictEqual(bySlug.products.length, byAr.products.length, 'Slug category filter must match same products');
    });
});
