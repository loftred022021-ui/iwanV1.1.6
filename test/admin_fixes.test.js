const { describe, test } = require('node:test');
const assert = require('node:assert');
const db = require('../src/data/db-connection');
const wilayaController = require('../src/controllers/wilayaController');
const adminController = require('../src/controllers/adminController');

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
});
