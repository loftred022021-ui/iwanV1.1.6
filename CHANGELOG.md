# Changelog

All notable changes to the Iwan e-commerce platform are documented in this file.

## [1.1.6] - 2026-12-12

### Fixes (admin dashboard review)
- **Settings page**: the form can no longer overwrite every stored setting with blanks when loading fails (save is disabled and an error is shown); the save button can no longer stay stuck on the spinner; stored category icons outside the preset list are kept; validation errors are shown in Arabic instead of raw error codes; saving with every payment method disabled is refused.
- **Wilayas**: unsaved edits survive search/filter/failed saves; "save all" works for rows hidden by a filter; the active toggle only saves the toggle; bulk update is now one atomic request (`PUT /api/wilayas/bulk`) instead of up to 58 calls; wilaya lookups no longer match two rows; database errors are no longer hidden behind default prices; an invalid wilaya id at checkout is rejected instead of silently charging the default shipping.
- **Orders / stock**: changing an order status is now one transaction with a row lock (no double stock restore); variant stock is restored on cancel/delete (new `order_items.variant_id`, migration 024); deleting a shipped/delivered order no longer returns stock.
- **Coupons**: strict validation (percent 0-100, no negative amounts, valid status/date); `max uses = 0` means unlimited; update only accepts known fields; no internal error text leaked.
- **Users**: account status is implemented for MySQL (migration 025), validated, 404 on unknown user, correct messages; disabled accounts cannot log in or refresh sessions.
- **Security**: wildcard `*.run.app` / `*.google.com` CORS origins are only trusted outside production.
- Minor: duplicate `class` attribute in pagination, logout now clears demo tokens, retry of `Request` objects keeps headers, review image/rating rendering hardened, `package.json` version aligned, test isolation fixed, new `test/admin_fixes.test.js`.

## [1.1.5] - 2026-11-06

### Fixes (payment flow)
- **Online payment (Edahabia gold card / CIB)**: the request that creates the Chargily payment session was sent without the CSRF token, so the server always answered 403 and the visitor was silently sent to the confirmation page as if nothing happened. The token is now sent; if the gateway cannot be reached the order stays saved and the confirmation page explains it.
- **Return URLs**: Chargily success/failure links were built from a hard-coded `http://localhost:3000` when `BASE_URL` was not set. They now use `BASE_URL`, then `RENDER_EXTERNAL_URL`, then the host of the request.
- **Payment method shown correctly**: the confirmation page always showed "Cash on delivery" because the translation pass overwrote the label. Confirmation, tracking, invoice, admin orders, e-mail, Telegram and CSV export now show the real method (cash, online payment, or CCP/BaridiMob transfer).
- **Bank transfer orders** were stored as cash on delivery by the MySQL repository; they are now stored as `bank-transfer`. Unknown methods still fall back to cash.
- **Invoice payment status** reads "awaiting online payment confirmation" / "awaiting bank transfer" instead of "to be collected in cash".
- **Demo mode**: a clear notice is shown after an online payment in simulation mode (no real charge, status stays pending).
- Documented the whole payment flow in `HANDOVER.md` and added regression tests.

## [1.1.4] - 2026-11-02

### Fixes (Picalica review round 2)
- **Text direction (French / English)**: the footer no longer keeps a right-to-left alignment; hard-coded `text-align: right` rules now follow the page direction, RTL-first margins/offsets use logical properties, directional icons (chevrons/arrows) flip in LTR, and phone inputs align with the page direction.
- **Announcement bar**: the store setting used to replace the whole bar (removing its container, icon and tracking link). Only the message text is updated now, and the default message is translated in French and English.
- **Shop filters**: redesigned the filter header (title on one line, clear "reset" pill button, close button only on mobile; it was wrongly visible on desktop).
- **Responsive**: featured-product categories and product tabs wrap instead of hiding behind an invisible horizontal scroller (not all categories were reachable on small and medium screens); featured products use 3 comfortable columns between 700px and 1199px (6 cards, no orphan row) and 4 columns from 1200px.
- **Localization**: product names, descriptions and category labels of the demo catalogue are translated on all cards (home, shop, wishlist, cart, checkout, similar products) through the shared `ProductI18n` module; product names use `dir="auto"` so owner-written Arabic text aligns correctly on LTR pages; fixed a bug that left stray Arabic letters in translated colour options (e.g. "Blanc ml ...").
- Added regression tests for text direction, wrapping tabs and the filter close button.

## [1.1.3] - 2026-10-30

### Changed
- **Product renamed to "Iwan" (إيوان)** as requested by the Picalica review team. Updated visible brand text in all three languages, page titles, documentation, demo e-mail addresses (now `example.com`), package name, Docker names and internal storage keys. Migration `023_rename_store_brand_defaults.sql` updates databases that still hold the old default name or e-mail; customised values are preserved.
- Removed the unused promotional translation key `rewaq_pro` from all locales.

### Performance
- Live-preview hosting: optional light self-ping (`/health` every 10 min) that runs only when `DEMO_MODE=true` and a public URL is available, to avoid cold starts on free hosting tiers. Disable with `KEEP_ALIVE=false`.

## [1.1.2] - 2026-10-28

### Fixes
- **Product images**: master image URLs (e.g. `/images/prod_camera.webp`) now resolve to the real photo (largest shipped variant) instead of the generic placeholder; admin thumbnails request 150px variants with a placeholder fallback; `build-responsive-images.js` can regenerate master images from the 800w variants.
- **Checkout & Cart**: amount and currency stay on one line in the review step; terms checkbox enlarged (24px) with a clearer border and larger link hit areas; inactive step numbers meet text contrast; added the `<main>` landmark to checkout and order confirmation; unified the Arabic term to "سلة التسوق".
- **Admin orders**: the "reset filters" button icon was invisible (grey on grey) and mispositioned; now rendered inside the button.

### Security & Compatibility
- Picalica (`picalica.com`) added to the iframe `frame-ancestors` policy and CORS allow-list for the live preview; header check and security test updated.
- `npm audit fix` for `multer` and `body-parser` (0 vulnerabilities); minor dependency updates.
- Docker image and CI moved from Node 20 (end of life) to Node 22.

### Cleanup
- Removed developer-only and unused files (AI Studio `metadata.json`, one-off scripts, a legacy image generator, an iframe test page), the store's own sales landing page, and unused or undocumented images (including two Unsplash photos not listed in `ASSETS_LICENSE.md`).
- Release checklist figures and the documentation version badge corrected.

### Review round fixes
- Checkout: payment methods now render full-width, one per row.
- Home: featured products use 2 columns on phones and 4 from 700px (no orphan row).
- Product page: similar products show their category instead of a generic label.
- Demo data: removed irrelevant gallery images (watch, cookware); migration 018 cleans live data and removes brand names from the demo camera text.

## [1.1.1] - 2026-10-16

### Marketplace Review & UX Optimizations (Beekalia Compliance)
- **Eliminated Dark Mode Flicker (FOUC)**: Added zero-latency inline theme-resolution script at the very top of `<head>` across all 21 HTML documents before stylesheet parsing. Removed body background transition on page load so dark mode renders instantaneously without any white flash or delayed color transition during page navigation. Added dynamic `.theme-transitioning` class only during user-initiated toggles.
- **Search Component Layout & Spacing**: Resolved the search button sticking issue across all viewports. Added a unified rounded pill container (`border-radius: 999px`), responsive internal gaps (`gap: 8px` to `gap: 10px`), separated button margins (`margin: 2px`), and comfortable input padding (`padding-inline: 4px 8px`) ensuring the search button never contacts the input edge or container boundary.
- **Titles & SEO Standardization**: Standardized main product and page titles across the entire store adhering strictly to the Beekalia format (`متجر إيوان - متجر إلكتروني عربي احترافي متعدد الأقسام`) without repeating keywords. Updated `title` and `meta description` tags across HTML files and synchronized all 3 locale dictionaries (`ar.json`, `en.json`, `fr.json`).
- **Comprehensive Assets Licensing Documentation**: Added [`ASSETS_LICENSE.md`](ASSETS_LICENSE.md) providing direct source URLs, authors, and commercial usage licenses for all demo images (Unsplash Commercial License), icons (Font Awesome 6 Free), typography (Google Fonts SIL OFL 1.1), flags, and branding assets.
- **Mobile Touch Usability (WCAG 2.5.5/2.5.8)**: Raised `.mobile-nav-item` touch targets to a minimum of 48px × 48px to meet AAA accessibility standards on touchscreen devices.
- **Hero CTA & Visual Contrast**: Re-engineered `.btn-hero-primary` with elevated contrast, warm orange gradient, 3D shadow, and pill border-radius. Raised card price contrast to 6.68:1 (light) and 8.21:1 (dark).
- **Dark Mode Skeleton Shimmer**: Added dark-mode aware `@keyframes skeleton-shimmer-dark` animation for product card skeletons.
- **Real-Time Input Validation**: Added live validation feedback to phone and order input fields in order tracking.
- **Rebuilt CSS Distribution**: Recompiled and minified all stylesheets (`css/style.min.css` and `admin/css/dashboard.min.css`) with LightningCSS.

## [1.1.0] - 2026-10-14

### New Features & Payments
- **Algerian CCP & BaridiMob Payment Support**: Integrated postal account configuration in the store settings with automated validation and digit normalization for CCP account numbers and keys (RIP / Clé).
- **Public Product Privacy & Margin Protection**: Completely removed `cost_price` from all public API responses (product lists, details, related recommendations), reserving profitability metrics exclusively for authenticated administrators.
- **Draft Products Access Control**: Draft products are strictly invisible to storefront visitors and return a clean 404 response even if accessed directly by ID.

### Security & Hardening
- **Public Store Settings Sanitization**: Enforced a strict key allow-list on the public `/api/settings` endpoint, ensuring operational secrets (such as Telegram bot tokens and chat IDs) are never exposed to clients.
- **Strict Content Security Policy (CSP)**: Enhanced CSP headers with report-only mode and full external script compliance; all inline scripts eliminated.
- **CORS & Rate Limiting Hardening**: Removed wildcard origin rules for Render domains and added granular `RATE_LIMIT_*` environment variables.

### UI & Dark Mode Usability
- **Select Dropdown Dark Mode Fix**: Added `color-scheme: dark` and explicit `<option>` background/color styles to prevent native browser dropdown popups from rendering blank/white-on-white text in dark mode.
- **Autofill Dark Mode Normalization**: Standardized `:-webkit-autofill` styling across form inputs to blend seamlessly with dark themes.
- **Admin Settings & UI Polish**: Fixed duplicate click handlers on settings actions, Telegram test alerts, and image pickers.

### Quality Assurance & Testing
- **Comprehensive Test Suite Expansion**: Expanded automated test coverage to **72 automated tests across 9 suites** (including product privacy, store settings sanitation, database sessions, and checkout flows), running cleanly in-process.

## [1.0.1] - 2026-09-30

### Storefront & Checkout
- **Product Cards**: Removed legacy conflicting CSS in `css/style.css`; unified home, shop, and related product cards with one-line action buttons, clamped titles, and aligned price/stock rows.
- **Responsive Layout**: Cart and checkout layouts rebuilt with responsive CSS Grid (`minmax(0, 1fr)`) to prevent horizontal overflow on mobile viewports.
- **Invoice & Confirmation**: Standalone printable invoice (`invoice.html`) adapted for mobile devices with responsive customer info and horizontally scrollable line-item tables; excluded global storefront bottom navigation bar from print view.
- **Touch Targets**: Raised touch targets on mobile (buttons to min 36px, wishlist icons to 34px) for better usability.
- **Localization (i18n)**: Fixed input and textarea placeholder localization using `data-i18n-placeholder` across Arabic, French, and English; removed hardcoded strings; added parity checking script (`npm run check:i18n`).
- **Asset Optimization**: Local self-hosted Font Awesome and Google Fonts (`/fonts`, `/vendor/fontawesome`); automated CSS minification (`css/style.min.css`); automated Service Worker cache version hashing (`scripts/build-sw-hash.js`).

### Admin Dashboard
- **Responsive KPI Cards**: Dashboard KPI cards dynamically adapt to fill each row without orphan cards; numbers maintain currency symbol on a single line.
- **Minification**: Admin dashboard CSS minified via automated build pipeline (`admin/css/dashboard.min.css`).
- **Touch Usability**: Pagination controls updated with minimum 36px touch targets.

### Security & Authentication
- **Database-Backed Sessions**: Transitioned session management to MySQL (`sessions` table) with server-side revocation (`revokeSession`, `revokeAllUserSessions`) and in-memory TTL caching (`SESSION_CACHE_TTL_MS`), ensuring user sessions survive server restarts while retaining instant invalidation capabilities.
- **Strict Content Security Policy (CSP)**: Completely eliminated inline scripts and event handlers across public and admin pages; enforced strict CSP via Helmet with conditional `CSP_REPORT_ONLY` support and dynamic pixel loader for Facebook, TikTok, and Google Analytics.
- **Production Guardrails**: Prevented demo seeding (`scripts/seedDemoData.js`) and demo product auto-injection from running when `NODE_ENV=production`.
- **Database Test Guard**: Enforced `*_test` naming requirement on database connections during automated test runs (`test/all.test.js`) to safeguard production databases.
- **Container Hardening**: Dockerfile updated with non-root `node` user, `--omit=dev` production installation, and native Docker `HEALTHCHECK`.

## [1.0.0] - Initial Release
- Complete Arabic (RTL), French, and English e-commerce store with Express and MySQL 8.
- Chargily Pay V2 (EDAHABIA / CIB) and Cash on Delivery (COD) payment integrations.
- Role-based admin dashboard for orders, products, variants, reviews, coupons, and customers.
- Direct 1-Click order checkout, order tracking, and thermal invoice printing.
