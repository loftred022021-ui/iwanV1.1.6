const { describe, test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');

/** Returns the declaration blocks whose selector matches the given pattern. */
function blocksFor(selectorPattern) {
    const out = [];
    const re = /([^{}]+)\{([^{}]*)\}/g;
    let m;
    while ((m = re.exec(css)) !== null) {
        if (selectorPattern.test(m[1].trim())) out.push(m[2]);
    }
    return out;
}

describe('RTL / LTR support (French & English)', () => {
    test('Footer rules follow the page direction instead of a hard-coded right alignment', () => {
        const footerBlocks = blocksFor(/^\.footer-(grid|col)\b/);
        assert.ok(footerBlocks.length > 0, 'footer rules should exist');
        footerBlocks.forEach((block) => {
            assert.ok(!/text-align:\s*right/.test(block), 'footer rules must not force text-align: right');
        });
    });

    test('LTR pages have an explicit left-aligned footer', () => {
        assert.ok(/html\[dir="ltr"\]\s*footer\s*\{[^}]*text-align:\s*left/.test(css));
    });

    test('Directional icons are flipped in LTR', () => {
        assert.ok(/html\[dir="ltr"\][^{]*fa-chevron-right[^{]*\{[^}]*scaleX\(-1\)/.test(css));
    });

    test('Locales define the translated announcement bar text', () => {
        ['ar', 'fr', 'en'].forEach((lang) => {
            const dict = JSON.parse(fs.readFileSync(path.join(root, 'locales', `${lang}.json`), 'utf8'));
            assert.ok(dict.home && dict.home.announcement_bar, `${lang}.json is missing home.announcement_bar`);
        });
    });

    test('Shared product localization module is exposed by i18n.js', () => {
        const src = fs.readFileSync(path.join(root, 'js', 'i18n.js'), 'utf8');
        assert.ok(src.includes('window.ProductI18n'));
        assert.ok(src.includes('function category('));
    });

    test('Store pages and cart listen to languageChanged for instant product translation without reload', () => {
        const indexSrc = fs.readFileSync(path.join(root, 'js', 'pages', 'index.js'), 'utf8');
        const cartSrc = fs.readFileSync(path.join(root, 'js', 'cart.js'), 'utf8');
        const cartPageSrc = fs.readFileSync(path.join(root, 'js', 'pages', 'cart.js'), 'utf8');
        const checkoutSrc = fs.readFileSync(path.join(root, 'js', 'checkout.js'), 'utf8');
        const shopSrc = fs.readFileSync(path.join(root, 'js', 'pages', 'shop.js'), 'utf8');
        const productSrc = fs.readFileSync(path.join(root, 'js', 'pages', 'product.js'), 'utf8');

        assert.ok(indexSrc.includes('languageChanged'), 'index.js must listen to languageChanged to update featured products');
        assert.ok(cartSrc.includes('languageChanged'), 'cart.js must listen to languageChanged to update cart drawer');
        assert.ok(cartPageSrc.includes('languageChanged'), 'pages/cart.js must listen to languageChanged to update cart items');
        assert.ok(checkoutSrc.includes('languageChanged'), 'checkout.js must listen to languageChanged to update review items');
        assert.ok(shopSrc.includes('languageChanged'), 'shop.js must listen to languageChanged to re-render products');
        assert.ok(productSrc.includes('languageChanged'), 'product.js must listen to languageChanged to update product details');
    });

    test('Back-to-top button aligns correctly in LTR and RTL across screen sizes', () => {
        assert.ok(/html\[dir="ltr"\]\s*\.back-to-top-btn[^{]*\{[^}]*right:\s*16px/.test(css), 'LTR mobile back-to-top button should anchor right');
        assert.ok(/html\[dir="rtl"\]\s*\.back-to-top-btn[^{]*\{[^}]*left:\s*16px/.test(css), 'RTL mobile back-to-top button should anchor left');
        assert.ok(/html\[dir="ltr"\]\s*\.back-to-top-btn[^{]*\{[^}]*right:\s*20px/.test(css), 'LTR tablet/medium back-to-top button should anchor right');
        assert.ok(/html\[dir="rtl"\]\s*\.back-to-top-btn[^{]*\{[^}]*left:\s*20px/.test(css), 'RTL tablet/medium back-to-top button should anchor left');
    });

    test('Back-to-top button clears mobile bottom nav bar with safe-area fallback', () => {
        assert.ok(/bottom:\s*calc\(86px\s*\+\s*env\(safe-area-inset-bottom,\s*0px\)\)/.test(css), 'Mobile back-to-top button must have clearance above nav bar with 0px fallback');
    });
});

describe('Responsive layout safeguards', () => {
    test('Category pills wrap instead of hiding behind an invisible scroller', () => {
        const last = css.slice(css.lastIndexOf('.category-pills-wrap {'));
        assert.ok(/flex-wrap:\s*wrap/.test(last));
    });

    test('Product tabs wrap on small screens', () => {
        assert.ok(/\.product-tabs \.tabs-header\s*\{[^}]*flex-wrap:\s*wrap/.test(css));
    });

    test('Filter close button is not forced visible on desktop', () => {
        const base = css.match(/\n\.filters-close-btn\s*\{([^}]*)\}/);
        assert.ok(base, 'base rule exists');
        assert.ok(!/display:\s*inline-flex/.test(base[1]));
    });
});
