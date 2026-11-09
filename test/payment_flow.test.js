const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const db = require('../src/data/db-connection');
const { normalizePaymentMethod } = require('../src/utils/paymentMethods');
const { resolveBaseUrl } = require('../src/utils/baseUrl');
const chargilyService = require('../src/services/chargilyService');
const storeConfig = require('../src/config/storeConfig');

const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

async function placeOrder(method) {
    const products = await db.getProducts();
    const list = Array.isArray(products) ? products : (products.products || products.data || []);
    let lastError;
    for (const p of list) {
        try {
            return await db.createOrder({
                userId: null,
                paymentMethod: method,
                shippingInfo: { fullName: 'Test Client', phone: '0550123456', wilayaId: 16, address: 'Rue 1', paymentMethod: method },
                cart: [{ id: p.id, quantity: 1 }]
            });
        } catch (err) {
            lastError = err;
        }
    }
    throw lastError || new Error('no product available for the test order');
}

describe('Payment methods (cash / Chargily gold card / bank transfer)', () => {
    test('normalizePaymentMethod keeps the three supported methods and defaults to cash', () => {
        assert.strictEqual(normalizePaymentMethod('cod'), 'cod');
        assert.strictEqual(normalizePaymentMethod('chargily'), 'chargily');
        assert.strictEqual(normalizePaymentMethod('bank-transfer'), 'bank-transfer');
        assert.strictEqual(normalizePaymentMethod('bitcoin'), 'cod');
        assert.strictEqual(normalizePaymentMethod(undefined, null), 'cod');
        assert.strictEqual(normalizePaymentMethod('cod', 'chargily'), 'chargily');
    });

    for (const method of ['cod', 'chargily', 'bank-transfer']) {
        test(`An order paid by "${method}" is stored with that payment method`, async () => {
            const order = await placeOrder(method);
            const saved = await db.getOrderById(order.id);
            assert.strictEqual(saved.payment_method, method);
            assert.strictEqual(saved.payment_status, 'pending');
        });
    }

    test('Unknown payment methods are stored as cash on delivery', async () => {
        const order = await placeOrder('bitcoin');
        assert.strictEqual((await db.getOrderById(order.id)).payment_method, 'cod');
    });
});

describe('Chargily checkout (simulation mode without API keys)', () => {
    test('Return URLs use the public site address, never a hard-coded localhost', async () => {
        const savedKey = storeConfig.chargily.secretKey;
        storeConfig.chargily.secretKey = ''; // force simulation mode whatever other suites configured
        const result = await chargilyService.createCheckout({
            orderId: 77,
            orderNumber: 'DZ-TEST',
            amount: 4200,
            customerName: 'Test',
            customerEmail: '',
            customerPhone: '0550123456',
            baseUrl: 'https://demo.example.org'
        });
        storeConfig.chargily.secretKey = savedKey;
        assert.ok(result.checkoutUrl.startsWith('https://demo.example.org/order-confirmation.html?id=77'));
        assert.ok(result.checkoutUrl.includes('simulation=chargily_test_mode'));
    });

    test('Base URL resolves from the environment first, then from the request host', () => {
        const req = { protocol: 'https', get: () => 'shop.example.org' };
        const saved = { b: process.env.BASE_URL, r: process.env.RENDER_EXTERNAL_URL };
        delete process.env.BASE_URL; delete process.env.RENDER_EXTERNAL_URL;
        assert.strictEqual(resolveBaseUrl(req), 'https://shop.example.org');
        process.env.RENDER_EXTERNAL_URL = 'https://iwan.onrender.com/';
        assert.strictEqual(resolveBaseUrl(req), 'https://iwan.onrender.com');
        process.env.BASE_URL = 'https://store.example.dz';
        assert.strictEqual(resolveBaseUrl(req), 'https://store.example.dz');
        if (saved.b === undefined) delete process.env.BASE_URL; else process.env.BASE_URL = saved.b;
        if (saved.r === undefined) delete process.env.RENDER_EXTERNAL_URL; else process.env.RENDER_EXTERNAL_URL = saved.r;
    });
});

describe('Checkout & confirmation pages (static safeguards)', () => {
    test('The gateway call sends the CSRF token (it used to be rejected with 403 and silently ignored)', () => {
        const src = read('js', 'checkout.js');
        assert.ok(/payHeaders\['X-CSRF-Token'\]/.test(src));
        assert.ok(src.includes('gatewayUnavailable'));
    });

    test('Confirmation, tracking and invoice pages label the real payment method', () => {
        assert.ok(read('js', 'main.js').includes('window.getPaymentMethodLabel'));
        for (const f of ['order-confirmation.js', 'track-order.js', 'invoice.js']) {
            assert.ok(read('js', 'pages', f).includes('getPaymentMethodLabel'), `${f} must use the shared label`);
        }
    });

    test('Live stores hide the card option until Chargily keys are configured', () => {
        const src = read('js', 'main.js');
        assert.ok(src.includes('chargily_configured'));
        assert.ok(read('src', 'controllers', 'adminController.js').includes('chargily_configured'));
    });

    test('Payment notices are translated in all languages', () => {
        for (const lang of ['ar', 'fr', 'en']) {
            const d = JSON.parse(read('locales', `${lang}.json`));
            assert.ok(d.messages.payment_gateway_unavailable && d.messages.payment_demo_notice);
            assert.ok(d.invoice.status_pending_epay && d.invoice.status_pending_bank);
        }
    });
});
