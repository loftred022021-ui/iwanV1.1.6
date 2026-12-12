const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const db = require('../src/data/db-connection');
const wilayaController = require('../src/controllers/wilayaController');
const adminController = require('../src/controllers/adminController');
const orderController = require('../src/controllers/orderController');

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

    test('Invoice title locales do not hardcode old store branding and invoice.js updates invDocTitle', () => {
        for (const lang of ['ar', 'fr', 'en']) {
            const dict = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', `${lang}.json`), 'utf8'));
            assert.ok(!/إيوان|iwan/i.test(dict.invoice.title), `${lang} invoice.title must not hardcode old brand: ${dict.invoice.title}`);
        }
        const invoiceHtml = fs.readFileSync(path.join(__dirname, '..', 'invoice.html'), 'utf8');
        assert.ok(invoiceHtml.includes('id="invDocTitle"'), 'invoice.html must expose #invDocTitle');
        const invoiceJs = fs.readFileSync(path.join(__dirname, '..', 'js', 'pages', 'invoice.js'), 'utf8');
        assert.ok(invoiceJs.includes('invDocTitle'), 'invoice.js must sync #invDocTitle with dynamic store_name');
    });

    test('orderController.trackOrder returns wilaya_name and delivery_type without leaking PII', async () => {
        const wilaya2 = await db.getWilayaById(2);
        // Own product: do not depend on stock left over by other suites sharing the same state
        const trackProductId = await db.createProduct({
            name: 'منتج اختبار التتبع',
            category: 'عام',
            price: 1000,
            stock: 10,
            status: 'active',
            description: 'اختبار تتبع الطلب'
        });
        const created = await db.createOrder({
            shippingInfo: {
                fullName: 'اختبار التتبع',
                phone: '0550112233',
                wilayaId: 2,
                address: 'شارع الاستقلال رقم 5',
                deliveryType: 'desk'
            },
            cart: [{ id: trackProductId, quantity: 1 }]
        });
        assert.ok(created && created.id, 'Order should be created');

        const res = mockRes();
        await orderController.trackOrder({
            query: { orderId: String(created.id), phone: '0550112233' }
        }, res);
        assert.strictEqual(res.statusCode, 200);
        assert.ok(res.body && res.body.order, 'Response must contain order');
        assert.strictEqual(res.body.order.wilaya_name, wilaya2 ? wilaya2.name_ar : res.body.order.wilaya_name);
        assert.strictEqual(res.body.order.delivery_type, 'desk');
        assert.strictEqual(res.body.order.shipping_full_name, undefined);
        assert.strictEqual(res.body.order.phone, undefined);
        assert.strictEqual(res.body.order.email, undefined);
        assert.strictEqual(res.body.order.address, undefined);
        assert.strictEqual(res.body.order.shipping_address, undefined);
    });
});
