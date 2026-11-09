/**
 * Payment methods accepted by the store.
 *  - cod           : cash on delivery
 *  - chargily      : online payment (Edahabia gold card / CIB) through Chargily Pay
 *  - bank-transfer : CCP / BaridiMob / bank transfer confirmed manually by the store
 * Any unknown value falls back to cash on delivery.
 */
const ALLOWED_PAYMENT_METHODS = ['cod', 'chargily', 'bank-transfer'];

function normalizePaymentMethod(...candidates) {
    if (candidates.includes('chargily')) return 'chargily';
    const found = candidates.find((c) => typeof c === 'string' && ALLOWED_PAYMENT_METHODS.includes(c));
    return found || 'cod';
}

module.exports = { ALLOWED_PAYMENT_METHODS, normalizePaymentMethod };
