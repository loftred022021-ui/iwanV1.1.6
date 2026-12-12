const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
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

describe('58 Wilayas Admin Controls & Storefront UI Customization', () => {
    test.before(async () => {
        await db.initializeDatabase();
    });

    test('PUT /api/wilayas/:id handler updates prices, duration, and active state', async () => {
        const orig = await db.getWilayaById(16);
        assert.ok(orig, 'Wilaya 16 must exist');

        const prodResult = await db.getProducts();
        const products = Array.isArray(prodResult) ? prodResult : ((prodResult && prodResult.products) || []);
        const inStockProduct = products.find(p => p.status === 'active' && Number(p.stock) > 0);
        const testProductId = inStockProduct
            ? inStockProduct.id
            : await db.createProduct({
                name: 'منتج اختبار الولايات',
                category: 'عام',
                price: 1000,
                stock: 10,
                status: 'active',
                description: 'اختبار تعطيل الولاية'
            });

        try {
            const res = mockRes();
            await wilayaController.updateWilayaPrice({
                params: { id: '16' },
                body: {
                    home_delivery_price: 450,
                    desk_delivery_price: 280,
                    delivery_time_days: '24 ساعة',
                    is_active: false
                }
            }, res);

            assert.strictEqual(res.statusCode, 200);
            assert.strictEqual(res.body.wilaya.home_delivery_price, 450);
            assert.strictEqual(res.body.wilaya.desk_delivery_price, 280);
            assert.strictEqual(res.body.wilaya.delivery_time_days, '24 ساعة');
            assert.strictEqual(res.body.wilaya.is_active, false);

            // Disabled wilaya cannot accept orders
            await assert.rejects(
                () => db.createOrder({
                    cart: [{ id: testProductId, quantity: 1 }],
                    shippingInfo: { fullName: 'Test', phone: '0550112233', address: 'Test', wilayaId: 16, deliveryType: 'home' }
                }),
                /التوصيل غير متاح/
            );
        } finally {
            const restoreRes = mockRes();
            await wilayaController.updateWilayaPrice({
                params: { id: '16' },
                body: {
                    home_delivery_price: orig.home_delivery_price,
                    desk_delivery_price: orig.desk_delivery_price,
                    delivery_time_days: orig.delivery_time_days,
                    is_active: orig.is_active
                }
            }, restoreRes);
            assert.strictEqual(restoreRes.statusCode, 200);
        }
    });

    test('PUT /api/wilayas/:id rejects negative prices or invalid active values with 400', async () => {
        for (const badBody of [
            { home_delivery_price: -100 },
            { desk_delivery_price: 'abc' },
            { delivery_time_days: '   ' },
            { is_active: 'maybe' },
            {}
        ]) {
            const res = mockRes();
            await wilayaController.updateWilayaPrice({ params: { id: '16' }, body: badBody }, res);
            assert.strictEqual(res.statusCode, 400, JSON.stringify(badBody));
            assert.strictEqual(res.body.code, 'INVALID_WILAYA_DATA');
        }
    });

    test('Hero banner & navigation bar customization keys are public and validate URLs', async () => {
        const res = mockRes();
        await adminController.updateStoreSettings({
            body: {
                hero_badge_text: 'عروض الصيف',
                hero_title: 'تخفيضات كبرى على كل المنتجات',
                hero_image_desktop: '/images/hero-banner-desktop.webp',
                nav_cat_1_label: 'ملابس رجالية',
                nav_cat_1_url: 'shop.html?category=أزياء وملابس',
                nav_sync_category_cards: 'true'
            }
        }, res);
        assert.strictEqual(res.statusCode, 200);

        const pubRes = mockRes();
        await adminController.getPublicStoreSettings({}, pubRes);
        assert.strictEqual(pubRes.statusCode, 200);
        assert.strictEqual(pubRes.body.hero_badge_text, 'عروض الصيف');
        assert.strictEqual(pubRes.body.hero_title, 'تخفيضات كبرى على كل المنتجات');
        assert.strictEqual(pubRes.body.nav_cat_1_label, 'ملابس رجالية');

        const badRes = mockRes();
        await adminController.updateStoreSettings({
            body: { nav_cat_1_url: 'javascript:alert(1)' }
        }, badRes);
        assert.strictEqual(badRes.statusCode, 400);
        assert.strictEqual(badRes.body.code, 'INVALID_SETTING_URL');
    });

    test('Category icons and thumbnail images validate safely and become public', async () => {
        const res = mockRes();
        await adminController.updateStoreSettings({
            body: {
                nav_cat_1_icon: 'fas fa-mound',
                nav_cat_2_icon: 'fas fa-bucket',
                nav_cat_1_image: '/images/logo.png'
            }
        }, res);
        assert.strictEqual(res.statusCode, 200);

        const pubRes = mockRes();
        await adminController.getPublicStoreSettings({}, pubRes);
        assert.strictEqual(pubRes.statusCode, 200);
        assert.strictEqual(pubRes.body.nav_cat_1_icon, 'fas fa-mound');
        assert.strictEqual(pubRes.body.nav_cat_2_icon, 'fas fa-bucket');
        assert.strictEqual(pubRes.body.nav_cat_1_image, '/images/logo.png');

        const badIconRes = mockRes();
        await adminController.updateStoreSettings({
            body: { nav_cat_1_icon: 'fas fa-leaf" onclick="alert(1)' }
        }, badIconRes);
        assert.strictEqual(badIconRes.statusCode, 400);
        assert.strictEqual(badIconRes.body.code, 'INVALID_SETTING_ICON');

        const badImgRes = mockRes();
        await adminController.updateStoreSettings({
            body: { nav_cat_1_image: 'javascript:alert(1)' }
        }, badImgRes);
        assert.strictEqual(badImgRes.statusCode, 400);
        assert.strictEqual(badImgRes.body.code, 'INVALID_SETTING_URL');
    });

    test('Arabic category creation preserves distinct slugs instead of colliding', async () => {
        const suffix = Date.now();
        const id1 = await db.createCategory({ name: `محسنات التربة ${suffix}` });
        const id2 = await db.createCategory({ name: `بذور وأسمدة ${suffix}` });
        assert.ok(id1 && id2 && id1 !== id2, 'Both Arabic categories must be created with distinct IDs');
        const cat1 = await db.getCategoryById(id1);
        const cat2 = await db.getCategoryById(id2);
        assert.ok(cat1.slug.includes('محسنات-التربة'), `Unexpected slug1: ${cat1.slug}`);
        assert.ok(cat2.slug.includes('بذور-وأسمدة'), `Unexpected slug2: ${cat2.slug}`);
    });

    test('Search input placeholders contain only dots across all locales', () => {
        for (const lang of ['ar', 'fr', 'en']) {
            const dict = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', `${lang}.json`), 'utf8'));
            assert.strictEqual(dict.common.search_placeholder, '...', `${lang} common.search_placeholder`);
            assert.strictEqual(dict.common.search_placeholder_short, '...', `${lang} common.search_placeholder_short`);
            assert.strictEqual(dict.shop.search_placeholder, '...', `${lang} shop.search_placeholder`);
        }
    });
});
