const db = require('../data/db-connection.js');
const storeConfig = require('../config/storeConfig');
const { revokeAllUserSessions } = require('../utils/tokenUtils');

async function getDashboardStats(req, res) {
    try {
        const stats = await db.getAdminDashboardStats();
        res.json(stats);
    } catch (error) {
        console.error('Error fetching admin stats:', error);
        res.status(500).json({ error: 'خطأ في جلب إحصائيات لوحة التحكم', message: 'خطأ في جلب إحصائيات لوحة التحكم', code: 'ADMIN_STATS_FAILED' });
    }
}

async function getPublicConfig(req, res) {
    try {
        res.json({
            storeName: storeConfig.storeName,
            storeTagline: storeConfig.storeTagline,
            storePhone: storeConfig.storePhone,
            storeEmail: storeConfig.storeEmail,
            storeAddress: storeConfig.storeAddress,
            currencySymbol: storeConfig.currencySymbol,
            currencyCode: storeConfig.currencyCode,
            chargilyEnabled: Boolean(storeConfig.chargily.publicKey),
            chargilyPublicKey: storeConfig.chargily.publicKey,
            chargilyMode: storeConfig.chargily.mode
        });
    } catch (error) {
        res.status(500).json({ error: 'خطأ في جلب إعدادات المتجر', message: 'خطأ في جلب إعدادات المتجر', code: 'STORE_CONFIG_FAILED' });
    }
}

// --- Customers Handlers ---
async function getAdminUsers(req, res) {
    try {
        const { search, role, page, limit } = req.query;
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
        const result = await db.getAdminUsers({ search, role, page: pageNum, limit: limitNum });
        res.json(result);
    } catch (error) {
        console.error('Error fetching admin users:', error);
        res.status(500).json({ error: 'خطأ في جلب قائمة العملاء', message: 'خطأ في جلب قائمة العملاء', code: 'CUSTOMERS_FETCH_FAILED' });
    }
}

async function getAdminUserById(req, res) {
    try {
        const userId = parseInt(req.params.id, 10);
        if (isNaN(userId)) return res.status(400).json({ error: 'معرف المستخدم غير صالح', message: 'معرف المستخدم غير صالح', code: 'INVALID_USER_ID' });
        const user = await db.getAdminUserById(userId);
        if (!user) return res.status(404).json({ error: 'المستخدم غير موجود', message: 'المستخدم غير موجود', code: 'USER_NOT_FOUND' });
        res.json(user);
    } catch (error) {
        console.error('Error fetching admin user details:', error);
        res.status(500).json({ error: 'خطأ في جلب بيانات العميل', message: 'خطأ في جلب بيانات العميل', code: 'CUSTOMER_FETCH_FAILED' });
    }
}

// --- Coupons Handlers ---
async function getAdminCoupons(req, res) {
    try {
        const { search, status } = req.query;
        const coupons = await db.getCoupons({ search, status });
        res.json(coupons);
    } catch (error) {
        console.error('Error fetching coupons:', error);
        res.status(500).json({ error: 'خطأ في جلب قسائم الخصم', message: 'خطأ في جلب قسائم الخصم', code: 'COUPONS_FETCH_FAILED' });
    }
}

const COUPON_STATUSES = ['active', 'inactive', 'expired'];

function validateCouponPayload(body, { partial = false } = {}) {
    const out = {};
    const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v));
    if (!partial || body.discountPercent !== undefined) {
        const v = body.discountPercent === undefined || body.discountPercent === '' ? 0 : num(body.discountPercent);
        if (!Number.isFinite(v) || v < 0 || v > 100) return { error: 'نسبة الخصم يجب أن تكون بين 0 و 100' };
        out.discountPercent = v;
    }
    if (!partial || body.discountAmount !== undefined) {
        const v = body.discountAmount === undefined || body.discountAmount === '' ? 0 : num(body.discountAmount);
        if (!Number.isFinite(v) || v < 0) return { error: 'مبلغ الخصم يجب ألا يكون سالبًا' };
        out.discountAmount = v;
    }
    if (!partial || body.minOrderAmount !== undefined) {
        const v = body.minOrderAmount === undefined || body.minOrderAmount === '' ? 0 : num(body.minOrderAmount);
        if (!Number.isFinite(v) || v < 0) return { error: 'الحد الأدنى للطلب غير صالح' };
        out.minOrderAmount = v;
    }
    if (!partial || body.maxUses !== undefined) {
        const v = body.maxUses === undefined || body.maxUses === '' ? 0 : num(body.maxUses);
        if (!Number.isInteger(v) || v < 0) return { error: 'عدد الاستخدامات يجب أن يكون عددًا صحيحًا (0 = غير محدود)' };
        out.maxUses = v;
    }
    if (body.status !== undefined) {
        if (!COUPON_STATUSES.includes(body.status)) return { error: 'حالة الكوبون غير صالحة' };
        out.status = body.status;
    }
    if (body.expiresAt !== undefined) {
        if (body.expiresAt === null || body.expiresAt === '') out.expiresAt = null;
        else if (Number.isNaN(new Date(body.expiresAt).getTime())) return { error: 'تاريخ الانتهاء غير صالح' };
        else out.expiresAt = body.expiresAt;
    }
    if (!partial && !(out.discountPercent > 0) && !(out.discountAmount > 0)) {
        return { error: 'يجب تحديد نسبة خصم أو مبلغ خصم' };
    }
    return { value: out };
}

async function createCoupon(req, res) {
    try {
        const { code, discountPercent, discountAmount, minOrderAmount, maxUses, status, expiresAt } = req.body;
        if (!code || !String(code).trim()) {
            return res.status(400).json({ error: 'رمز الكوبون مطلوب', message: 'رمز الكوبون مطلوب', code: 'COUPON_CODE_REQUIRED' });
        }
        const cleanCode = String(code).trim().toUpperCase();
        const existing = await db.getCouponByCode(cleanCode);
        if (existing) {
            return res.status(400).json({ error: 'رمز الكوبون موجود بالفعل', message: 'رمز الكوبون موجود بالفعل', code: 'COUPON_ALREADY_EXISTS' });
        }

        const checked = validateCouponPayload({ discountPercent, discountAmount, minOrderAmount, maxUses, status, expiresAt });
        if (checked.error) {
            return res.status(400).json({ error: checked.error, message: checked.error, code: 'INVALID_COUPON_DATA' });
        }

        const id = await db.createCoupon({
            code: cleanCode,
            discountPercent: checked.value.discountPercent,
            discountAmount: checked.value.discountAmount,
            minOrderAmount: checked.value.minOrderAmount,
            maxUses: checked.value.maxUses,
            status: checked.value.status || 'active',
            expiresAt: checked.value.expiresAt || null
        });

        res.status(201).json({ message: 'تم إنشاء قسيمة الخصم بنجاح', id });
    } catch (error) {
        console.error('Error creating coupon:', error);
        res.status(500).json({ error: 'خطأ في إنشاء قسيمة الخصم', message: 'خطأ في إنشاء قسيمة الخصم', code: 'COUPON_CREATE_FAILED' });
    }
}

async function updateCoupon(req, res) {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return res.status(400).json({ error: 'معرف الكوبون غير صالح', message: 'معرف الكوبون غير صالح', code: 'INVALID_COUPON_ID' });
        const body = req.body || {};
        const checked = validateCouponPayload(body, { partial: true });
        if (checked.error) {
            return res.status(400).json({ error: checked.error, message: checked.error, code: 'INVALID_COUPON_DATA' });
        }
        const allowed = { ...checked.value };
        if (body.code !== undefined) allowed.code = String(body.code).trim().toUpperCase();
        const success = await db.updateCoupon(id, allowed);
        if (!success) return res.status(404).json({ error: 'الكوبون غير موجود', message: 'الكوبون غير موجود', code: 'COUPON_NOT_FOUND' });
        res.json({ message: 'تم تحديث الكوبون بنجاح' });
    } catch (error) {
        console.error('Error updating coupon:', error);
        res.status(500).json({ error: 'خطأ في تحديث الكوبون', message: 'خطأ في تحديث الكوبون', code: 'COUPON_UPDATE_FAILED' });
    }
}

async function deleteCoupon(req, res) {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return res.status(400).json({ error: 'معرف الكوبون غير صالح', message: 'معرف الكوبون غير صالح', code: 'INVALID_COUPON_ID' });
        const success = await db.deleteCoupon(id);
        if (!success) return res.status(404).json({ error: 'الكوبون غير موجود', message: 'الكوبون غير موجود', code: 'COUPON_NOT_FOUND' });
        res.json({ message: 'تم حذف الكوبون بنجاح' });
    } catch (error) {
        console.error('Error deleting coupon:', error);
        res.status(500).json({ error: 'خطأ في حذف الكوبون', message: 'خطأ في حذف الكوبون', code: 'COUPON_DELETE_FAILED' });
    }
}

// --- Reviews Handlers ---
async function getAdminReviews(req, res) {
    try {
        const { status, rating, productId, search, page, limit } = req.query;
        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
        const result = await db.getAdminReviews({ status, rating: rating ? Number(rating) : null, productId, search, page: pageNum, limit: limitNum });
        res.json(result);
    } catch (error) {
        console.error('Error fetching admin reviews:', error);
        res.status(500).json({ error: 'خطأ في جلب التقييمات', message: 'خطأ في جلب التقييمات', code: 'REVIEWS_FETCH_FAILED' });
    }
}

async function updateReviewStatus(req, res) {
    try {
        const id = parseInt(req.params.id, 10);
        const { status } = req.body;
        if (isNaN(id)) return res.status(400).json({ error: 'معرف التقييم غير صالح', message: 'معرف التقييم غير صالح', code: 'INVALID_REVIEW_ID' });
        if (!['approved', 'pending', 'rejected'].includes(status)) {
            return res.status(400).json({ error: 'حالة التقييم غير صالحة', message: 'حالة التقييم غير صالحة', code: 'INVALID_REVIEW_STATUS' });
        }
        const success = await db.updateReviewStatus(id, status);
        if (!success) return res.status(404).json({ error: 'التقييم غير موجود', message: 'التقييم غير موجود', code: 'REVIEW_NOT_FOUND' });
        res.json({ message: 'تم تحديث حالة التقييم بنجاح' });
    } catch (error) {
        console.error('Error updating review status:', error);
        res.status(500).json({ error: 'خطأ في تحديث حالة التقييم', message: 'خطأ في تحديث حالة التقييم', code: 'REVIEW_UPDATE_FAILED' });
    }
}

async function deleteReview(req, res) {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return res.status(400).json({ error: 'معرف التقييم غير صالح', message: 'معرف التقييم غير صالح', code: 'INVALID_REVIEW_ID' });
        const success = await db.deleteReview(id);
        if (!success) return res.status(404).json({ error: 'التقييم غير موجود', message: 'التقييم غير موجود', code: 'REVIEW_NOT_FOUND' });
        res.json({ message: 'تم حذف التقييم بنجاح' });
    } catch (error) {
        console.error('Error deleting review:', error);
        res.status(500).json({ error: 'خطأ في حذف التقييم', message: 'خطأ في حذف التقييم', code: 'REVIEW_DELETE_FAILED' });
    }
}

// Settings that may be exposed to anonymous visitors (storefront). Everything else
// (e.g. telegram_bot_token, telegram_chat_id) stays admin-only.
const PUBLIC_SETTING_KEYS = [
    'store_name', 'store_logo', 'store_favicon', 'store_tagline',
    'store_phone', 'store_whatsapp', 'store_email', 'store_address', 'store_currency',
    'facebook_url', 'instagram_url', 'tiktok_url',
    'shipping_policy', 'return_policy', 'warranty_policy',
    'enable_cod', 'enable_chargily', 'enable_ccp',
    'ccp_account_number', 'ccp_account_key', 'ccp_rip', 'ccp_account_holder',
    'announcement_bar_text',
    'hero_badge_text', 'hero_title', 'hero_subtitle',
    'hero_primary_btn_text', 'hero_primary_btn_url',
    'hero_secondary_btn_text', 'hero_secondary_btn_url',
    'hero_image_desktop', 'hero_image_mobile',
    'home_categories_title', 'home_categories_subtitle',
    'home_featured_title', 'home_featured_subtitle',
    'nav_home_label', 'nav_home_url',
    'nav_all_label', 'nav_all_url',
    'nav_cat_1_label', 'nav_cat_1_url', 'nav_cat_1_icon', 'nav_cat_1_image',
    'nav_cat_2_label', 'nav_cat_2_url', 'nav_cat_2_icon', 'nav_cat_2_image',
    'nav_cat_3_label', 'nav_cat_3_url', 'nav_cat_3_icon', 'nav_cat_3_image',
    'nav_cat_4_label', 'nav_cat_4_url', 'nav_cat_4_icon', 'nav_cat_4_image',
    'nav_cat_5_label', 'nav_cat_5_url', 'nav_cat_5_icon', 'nav_cat_5_image',
    'nav_sync_category_cards',
    'facebook_pixel_id', 'tiktok_pixel_id', 'google_analytics_id', 'snapchat_pixel_id', 'google_client_id'
];

// CCP / BaridiMob account fields: digits only, bounded length.
const CCP_DIGIT_FIELDS = { ccp_account_number: 20, ccp_account_key: 4, ccp_rip: 24 };

const SETTING_URL_FIELDS = [
    'store_logo', 'store_favicon', 'facebook_url', 'instagram_url', 'tiktok_url',
    'hero_primary_btn_url', 'hero_secondary_btn_url', 'hero_image_desktop', 'hero_image_mobile',
    'nav_home_url', 'nav_all_url',
    'nav_cat_1_url', 'nav_cat_2_url', 'nav_cat_3_url', 'nav_cat_4_url', 'nav_cat_5_url',
    'nav_cat_1_image', 'nav_cat_2_image', 'nav_cat_3_image', 'nav_cat_4_image', 'nav_cat_5_image'
];

const SETTING_ICON_FIELDS = [
    'nav_cat_1_icon', 'nav_cat_2_icon', 'nav_cat_3_icon', 'nav_cat_4_icon', 'nav_cat_5_icon'
];
const SAFE_FA_ICON_RE = /^(?:(?:fas|far|fab|fa-solid|fa-regular|fa-brands)\s+)?fa-[a-z0-9-]+$/i;

const SETTING_TEXT_LIMITS = {
    store_tagline: 160,
    hero_badge_text: 120,
    hero_title: 200,
    hero_subtitle: 400,
    hero_primary_btn_text: 80,
    hero_secondary_btn_text: 80,
    home_categories_title: 120,
    home_categories_subtitle: 250,
    home_featured_title: 120,
    home_featured_subtitle: 250,
    nav_home_label: 60,
    nav_all_label: 60,
    nav_cat_1_label: 60,
    nav_cat_2_label: 60,
    nav_cat_3_label: 60,
    nav_cat_4_label: 60,
    nav_cat_5_label: 60
};

function isUnsafeSettingUrl(raw) {
    const val = String(raw || '').trim();
    if (!val) return false;
    const normalized = val.replace(/[\u0000-\u001F\u007F\s]+/g, '').toLowerCase();
    return /^(javascript|vbscript|data:text\/html):/.test(normalized) || normalized.startsWith('javascript:') || normalized.startsWith('vbscript:') || normalized.startsWith('data:text/html');
}

function validateSettingsPayload(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { error: 'INVALID_SETTINGS_PAYLOAD' };
    }
    for (const [key, maxLen] of Object.entries(CCP_DIGIT_FIELDS)) {
        if (body[key] === undefined || body[key] === null || body[key] === '') continue;
        const value = String(body[key]).replace(/\s+/g, '');
        if (!/^\d+$/.test(value) || value.length > maxLen) return { error: 'INVALID_CCP_FIELD' };
        body[key] = value;
    }
    for (const key of SETTING_URL_FIELDS) {
        if (body[key] === undefined || body[key] === null) continue;
        const val = String(body[key]).trim();
        if (isUnsafeSettingUrl(val)) {
            return { error: 'INVALID_SETTING_URL' };
        }
        body[key] = val.slice(0, 500);
    }
    for (const key of SETTING_ICON_FIELDS) {
        if (body[key] === undefined || body[key] === null) continue;
        const val = String(body[key]).trim().replace(/\s+/g, ' ');
        if (val && !SAFE_FA_ICON_RE.test(val)) {
            return { error: 'INVALID_SETTING_ICON' };
        }
        body[key] = val.slice(0, 60);
    }
    for (const [key, maxLen] of Object.entries(SETTING_TEXT_LIMITS)) {
        if (body[key] === undefined || body[key] === null) continue;
        body[key] = String(body[key]).trim().slice(0, maxLen);
    }
    if (body.store_email !== undefined && body.store_email !== null && String(body.store_email).trim() !== '') {
        const emailVal = String(body.store_email).trim();
        if (emailVal.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
            return { error: 'INVALID_SETTING_EMAIL' };
        }
        body.store_email = emailVal;
    }
    const socialUrlKeys = ['facebook_url', 'instagram_url', 'tiktok_url'];
    for (const sKey of socialUrlKeys) {
        if (body[sKey] === undefined || body[sKey] === null) continue;
        const sVal = String(body[sKey]).trim();
        if (sVal && !/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(sVal)) {
            return { error: 'INVALID_SETTING_URL' };
        }
    }
    if (body.ccp_account_holder !== undefined && body.ccp_account_holder !== null) {
        body.ccp_account_holder = String(body.ccp_account_holder).trim().slice(0, 80);
    }
    const payKeys = ['enable_cod', 'enable_chargily', 'enable_ccp'];
    if (payKeys.every(k => body[k] !== undefined) && payKeys.every(k => String(body[k]) === 'false')) {
        return { error: 'NO_PAYMENT_METHOD_ENABLED' };
    }
    return {};
}

const SETTINGS_ERROR_MESSAGES = {
    INVALID_SETTINGS_PAYLOAD: 'بيانات الإعدادات غير صالحة',
    INVALID_CCP_FIELD: 'حقول الحساب البريدي (CCP) يجب أن تحتوي على أرقام فقط وبطول مسموح',
    INVALID_SETTING_EMAIL: 'صيغة البريد الإلكتروني للمتجر غير صالحة',
    INVALID_SETTING_URL: 'يوجد رابط غير آمن أو غير صالح في الإعدادات',
    INVALID_SETTING_ICON: 'اسم الأيقونة غير صالح',
    NO_PAYMENT_METHOD_ENABLED: 'يجب تفعيل طريقة دفع واحدة على الأقل'
};

async function getPublicStoreSettings(req, res) {
    try {
        const all = await db.getStoreSettings();
        const publicSettings = {};
        for (const key of PUBLIC_SETTING_KEYS) {
            if (Object.prototype.hasOwnProperty.call(all, key)) publicSettings[key] = all[key];
        }
        publicSettings.demo_mode = process.env.DEMO_MODE === 'true';
        // true only when Chargily API keys are configured: live stores hide the card option otherwise
        publicSettings.chargily_configured = Boolean(storeConfig.chargily.secretKey);
        res.json(publicSettings);
    } catch (error) {
        console.error('Error fetching public store settings:', error);
        res.status(500).json({ error: 'خطأ في جلب إعدادات المتجر' });
    }
}

async function getStoreSettings(req, res) {
    try {
        const settings = await db.getStoreSettings();
        res.json(settings);
    } catch (error) {
        console.error('Error fetching store settings:', error);
        res.status(500).json({ error: 'خطأ في جلب إعدادات المتجر' });
    }
}

async function updateStoreSettings(req, res) {
    try {
        const check = validateSettingsPayload(req.body);
        if (check.error) {
            const msg = SETTINGS_ERROR_MESSAGES[check.error] || 'بيانات الإعدادات غير صالحة';
            return res.status(400).json({ error: msg, message: msg, code: check.error });
        }
        const updated = await db.updateStoreSettings(req.body);
        res.json({ message: 'تم حفظ الإعدادات بنجاح', settings: updated });
    } catch (error) {
        console.error('Error updating store settings:', error);
        res.status(500).json({ error: 'خطأ في حفظ الإعدادات', message: 'خطأ في حفظ الإعدادات', code: 'SETTINGS_SAVE_FAILED' });
    }
}

async function uploadMedia(req, res) {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'لم يتم رفع أي ملف', message: 'لم يتم رفع أي ملف', code: 'NO_FILE_UPLOADED' });
        }
        const fileUrl = req.file.url || `/images/${req.file.filename}`;
        res.status(201).json({
            message: 'تم رفع الملف بنجاح',
            url: fileUrl,
            storageProvider: req.file.storageProvider || 'local'
        });
    } catch (error) {
        console.error('Error uploading media:', error);
        res.status(500).json({ error: 'خطأ أثناء رفع الملف', message: 'خطأ أثناء رفع الملف', code: 'FILE_UPLOAD_FAILED' });
    }
}

async function updateUserRole(req, res) {
    try {
        const userId = parseInt(req.params.id, 10);
        const { role } = req.body;
        if (isNaN(userId)) return res.status(400).json({ error: 'معرف المستخدم غير صالح', message: 'معرف المستخدم غير صالح', code: 'INVALID_USER_ID' });
        if (!['customer', 'admin'].includes(role)) {
            return res.status(400).json({ error: 'نوع الدور غير صالح (customer أو admin)', message: 'نوع الدور غير صالح (customer أو admin)', code: 'INVALID_ROLE' });
        }

        // Safety: Prevent admin from changing their own role to prevent lockout
        if (req.userId && Number(req.userId) === userId && role !== 'admin') {
            return res.status(400).json({ error: 'لا يمكنك تغيير صلاحيات حسابك الخاص كمسؤول', message: 'لا يمكنك تغيير صلاحيات حسابك الخاص كمسؤول', code: 'CANNOT_CHANGE_OWN_ROLE' });
        }

        const success = await db.updateUserRole(userId, role);
        if (!success) return res.status(404).json({ error: 'المستخدم غير موجود', message: 'المستخدم غير موجود', code: 'USER_NOT_FOUND' });
        await revokeAllUserSessions(userId);
        res.json({ message: 'تم تحديث دور المستخدم بنجاح' });
    } catch (error) {
        console.error('Error updating user role:', error);
        res.status(500).json({ error: 'خطأ في تحديث دور المستخدم', message: 'خطأ في تحديث دور المستخدم', code: 'ROLE_UPDATE_FAILED' });
    }
}

async function updateUserStatus(req, res) {
    try {
        const userId = parseInt(req.params.id, 10);
        const { status, is_disabled } = req.body || {};
        if (isNaN(userId)) return res.status(400).json({ error: 'معرف المستخدم غير صالح', message: 'معرف المستخدم غير صالح', code: 'INVALID_USER_ID' });

        const newStatus = status !== undefined ? status : (is_disabled === true ? 'disabled' : (is_disabled === false ? 'active' : undefined));
        if (!['active', 'disabled'].includes(newStatus)) {
            return res.status(400).json({ error: 'حالة المستخدم غير صالحة (active أو disabled)', message: 'حالة المستخدم غير صالحة (active أو disabled)', code: 'INVALID_USER_STATUS' });
        }

        if (req.userId && Number(req.userId) === userId && newStatus === 'disabled') {
            return res.status(400).json({ error: 'لا يمكنك تعطيل حسابك الخاص كمسؤول', message: 'لا يمكنك تعطيل حسابك الخاص كمسؤول', code: 'CANNOT_DISABLE_OWN_ACCOUNT' });
        }

        const success = await db.updateUserStatus(userId, newStatus);
        if (!success) return res.status(404).json({ error: 'المستخدم غير موجود', message: 'المستخدم غير موجود', code: 'USER_NOT_FOUND' });
        if (newStatus === 'disabled') {
            await revokeAllUserSessions(userId);
        }
        res.json({ message: 'تم تحديث حالة المستخدم بنجاح' });
    } catch (error) {
        console.error('Error updating user status:', error);
        res.status(500).json({ error: 'خطأ في تحديث حالة المستخدم', message: 'خطأ في تحديث حالة المستخدم', code: 'USER_STATUS_UPDATE_FAILED' });
    }
}

async function deleteUser(req, res) {
    try {
        const userId = parseInt(req.params.id, 10);
        if (isNaN(userId)) return res.status(400).json({ error: 'معرف المستخدم غير صالح', message: 'معرف المستخدم غير صالح', code: 'INVALID_USER_ID' });

        // Safety: Prevent admin from deleting their own account
        if (req.userId && Number(req.userId) === userId) {
            return res.status(400).json({ error: 'لا يمكنك حذف حسابك الخاص كمسؤول', message: 'لا يمكنك حذف حسابك الخاص كمسؤول', code: 'CANNOT_DELETE_OWN_ACCOUNT' });
        }

        const success = await db.deleteUser(userId);
        if (!success) return res.status(404).json({ error: 'المستخدم غير موجود', message: 'المستخدم غير موجود', code: 'USER_NOT_FOUND' });
        await revokeAllUserSessions(userId);
        res.json({ message: 'تم حذف المستخدم بنجاح' });
    } catch (error) {
        console.error('Error deleting user:', error);
        res.status(500).json({ error: 'خطأ في حذف المستخدم', message: 'خطأ في حذف المستخدم', code: 'USER_DELETE_FAILED' });
    }
}

// --- Categories Handlers ---
async function getCategories(req, res) {
    try {
        const lang = req.query.lang || (req.headers['accept-language'] ? req.headers['accept-language'].slice(0, 2).toLowerCase() : null);
        const categories = await db.getCategories(lang);
        res.json(categories);
    } catch (error) {
        console.error('Error fetching categories:', error);
        res.status(500).json({ error: 'خطأ في جلب الأقسام', message: 'خطأ في جلب الأقسام', code: 'CATEGORIES_FETCH_FAILED' });
    }
}

async function getCategoryById(req, res) {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return res.status(400).json({ error: 'معرف القسم غير صالح', message: 'معرف القسم غير صالح', code: 'INVALID_CATEGORY_ID' });
        const lang = req.query.lang || (req.headers['accept-language'] ? req.headers['accept-language'].slice(0, 2).toLowerCase() : null);
        const category = await db.getCategoryById(id, lang);
        if (!category) return res.status(404).json({ error: 'القسم غير موجود', message: 'القسم غير موجود', code: 'CATEGORY_NOT_FOUND' });
        res.json(category);
    } catch (error) {
        console.error('Error fetching category:', error);
        res.status(500).json({ error: 'خطأ في جلب بيانات القسم', message: 'خطأ في جلب بيانات القسم', code: 'CATEGORY_FETCH_FAILED' });
    }
}

async function createCategory(req, res) {
    try {
        const { name, name_fr, name_en, slug } = req.body;
        if (!name || !String(name).trim()) {
            return res.status(400).json({ error: 'اسم القسم مطلوب', message: 'اسم القسم مطلوب', code: 'CATEGORY_NAME_REQUIRED' });
        }
        const id = await db.createCategory({ name: String(name).trim(), name_fr, name_en, slug });
        res.status(201).json({ message: 'تم إنشاء القسم بنجاح', id });
    } catch (error) {
        console.error('Error creating category:', error);
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ error: 'اسم القسم أو الرابط المرجعي موجود بالفعل', message: 'اسم القسم أو الرابط المرجعي موجود بالفعل', code: 'CATEGORY_ALREADY_EXISTS' });
        }
        res.status(500).json({ error: error.message || 'خطأ في إنشاء القسم', message: error.message || 'خطأ في إنشاء القسم', code: 'CATEGORY_CREATE_FAILED' });
    }
}

async function updateCategory(req, res) {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return res.status(400).json({ error: 'معرف القسم غير صالح', message: 'معرف القسم غير صالح', code: 'INVALID_CATEGORY_ID' });
        const success = await db.updateCategory(id, req.body);
        if (!success) return res.status(404).json({ error: 'القسم غير موجود', message: 'القسم غير موجود', code: 'CATEGORY_NOT_FOUND' });
        res.json({ message: 'تم تحديث القسم بنجاح' });
    } catch (error) {
        console.error('Error updating category:', error);
        res.status(500).json({ error: 'خطأ في تحديث القسم', message: 'خطأ في تحديث القسم', code: 'CATEGORY_UPDATE_FAILED' });
    }
}

async function deleteCategory(req, res) {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return res.status(400).json({ error: 'معرف القسم غير صالح', message: 'معرف القسم غير صالح', code: 'INVALID_CATEGORY_ID' });
        const success = await db.deleteCategory(id);
        if (!success) return res.status(404).json({ error: 'القسم غير موجود', message: 'القسم غير موجود', code: 'CATEGORY_NOT_FOUND' });
        res.json({ message: 'تم حذف القسم بنجاح' });
    } catch (error) {
        console.error('Error deleting category:', error);
        if (error.code === 'CATEGORY_HAS_PRODUCTS') {
            return res.status(409).json({ error: error.message, message: error.message, code: 'CATEGORY_HAS_PRODUCTS' });
        }
        res.status(500).json({ error: 'خطأ في حذف القسم', message: 'خطأ في حذف القسم', code: 'CATEGORY_DELETE_FAILED' });
    }
}

async function testTelegramAlert(req, res) {
    try {
        const { botToken, chatId } = req.body || {};
        const telegramService = require('../services/telegramService');
        const settings = await db.getStoreSettings().catch(() => ({}));
        const token = botToken || settings.telegram_bot_token || process.env.TELEGRAM_BOT_TOKEN;
        const id = chatId || settings.telegram_chat_id || process.env.TELEGRAM_CHAT_ID;

        if (!token || !id) {
            return res.status(400).json({ error: 'يرجى تقديم رمز البوت (Bot Token) ومعرّف المحادثة (Chat ID)', message: 'يرجى تقديم رمز البوت (Bot Token) ومعرّف المحادثة (Chat ID)', code: 'TELEGRAM_CONFIG_REQUIRED' });
        }

        const result = await telegramService.sendTestAlert(token, id);
        if (!result.success) {
            return res.status(400).json({ error: result.error || 'فشل إرسال رسالة الاختبار إلى تيليجرام', message: result.error || 'فشل إرسال رسالة الاختبار إلى تيليجرام', code: 'TELEGRAM_TEST_FAILED' });
        }

        res.json({ message: 'تم إرسال رسالة الاختبار بنجاح إلى حساب التيليجرام الخاص بك!' });
    } catch (error) {
        console.error('Error sending test Telegram message:', error);
        res.status(500).json({ error: error.message || 'خطأ أثناء اختبار إشعارات تيليجرام', message: error.message || 'خطأ أثناء اختبار إشعارات تيليجرام', code: 'TELEGRAM_TEST_FAILED' });
    }
}

module.exports = {
    getDashboardStats,
    getPublicConfig,
    getAdminUsers,
    getAdminUserById,
    updateUserRole,
    updateUserStatus,
    deleteUser,
    getCategories,
    getCategoryById,
    createCategory,
    updateCategory,
    deleteCategory,
    getAdminCoupons,
    createCoupon,
    updateCoupon,
    deleteCoupon,
    getAdminReviews,
    updateReviewStatus,
    deleteReview,
    getStoreSettings,
    getPublicStoreSettings,
    PUBLIC_SETTING_KEYS,
    updateStoreSettings,
    uploadMedia,
    testTelegramAlert
};
