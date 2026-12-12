const db = require('../data/db-connection.js');

async function getWilayas(req, res) {
    try {
        const wilayas = await db.getWilayas();
        res.json(wilayas);
    } catch (error) {
        console.error('Error fetching wilayas:', error);
        res.status(500).json({ error: 'خطأ في جلب قائمة الولايات', message: 'خطأ في جلب قائمة الولايات', code: 'WILAYAS_FETCH_FAILED' });
    }
}

async function getWilayaById(req, res) {
    try {
        const wilaya = await db.getWilayaById(req.params.id);
        if (!wilaya) return res.status(404).json({ error: 'الولاية غير موجودة', message: 'الولاية غير موجودة', code: 'WILAYA_NOT_FOUND' });
        res.json(wilaya);
    } catch (error) {
        console.error('Error fetching wilaya:', error);
        res.status(500).json({ error: 'خطأ في جلب بيانات الولاية', message: 'خطأ في جلب بيانات الولاية', code: 'WILAYA_FETCH_FAILED' });
    }
}

function parseWilayaPrice(value) {
    if (value === undefined) return { provided: false };
    const num = Number(value);
    if (value === null || value === '' || !Number.isFinite(num) || num < 0 || num > 1000000) {
        return { error: 'INVALID_WILAYA_DATA' };
    }
    return { provided: true, value: Math.round(num) };
}

function parseWilayaActive(value) {
    if (value === undefined) return { provided: false };
    if (value === true || value === 1 || value === 'true' || value === '1') {
        return { provided: true, value: true };
    }
    if (value === false || value === 0 || value === 'false' || value === '0') {
        return { provided: true, value: false };
    }
    return { error: 'INVALID_WILAYA_DATA' };
}

const INVALID_WILAYA = { error: 'بيانات تسعير الولاية غير صالحة', message: 'بيانات تسعير الولاية غير صالحة', code: 'INVALID_WILAYA_DATA' };

// Validates the editable wilaya fields. Returns { payload } or { error }.
function buildWilayaPayload(body) {
    const { home_delivery_price, desk_delivery_price, delivery_time_days, is_active } = body || {};

    const homeCheck = parseWilayaPrice(home_delivery_price);
    const deskCheck = parseWilayaPrice(desk_delivery_price);
    const activeCheck = parseWilayaActive(is_active);
    if (homeCheck.error || deskCheck.error || activeCheck.error) {
        return { error: INVALID_WILAYA };
    }

    const payload = {};
    if (homeCheck.provided) payload.home_delivery_price = homeCheck.value;
    if (deskCheck.provided) payload.desk_delivery_price = deskCheck.value;
    if (delivery_time_days !== undefined) {
        const cleanDuration = String(delivery_time_days === null ? '' : delivery_time_days).trim().slice(0, 50);
        if (!cleanDuration) {
            return { error: { error: 'مدة التوصيل غير صالحة', message: 'مدة التوصيل غير صالحة', code: 'INVALID_WILAYA_DATA' } };
        }
        payload.delivery_time_days = cleanDuration;
    }
    if (activeCheck.provided) payload.is_active = activeCheck.value;

    if (!Object.keys(payload).length) {
        return { error: { error: 'لم يتم إرسال أي بيانات للتحديث', message: 'لم يتم إرسال أي بيانات للتحديث', code: 'INVALID_WILAYA_DATA' } };
    }
    return { payload };
}

async function updateWilayaPrice(req, res) {
    try {
        const built = buildWilayaPayload(req.body);
        if (built.error) return res.status(400).json(built.error);

        const success = await db.updateWilayaPrice(req.params.id, built.payload);

        if (!success) return res.status(404).json({ error: 'الولاية غير موجودة', message: 'الولاية غير موجودة', code: 'WILAYA_NOT_FOUND' });
        const wilaya = await db.getWilayaById(req.params.id);
        res.json({ message: 'تم تحديث أسعار التوصيل للولاية بنجاح', wilaya });
    } catch (error) {
        console.error('Error updating wilaya price:', error);
        res.status(500).json({ error: 'خطأ في تحديث تسعير الولاية', message: 'خطأ في تحديث تسعير الولاية', code: 'WILAYA_UPDATE_FAILED' });
    }
}

// PUT /api/wilayas/bulk  body: { ids: [..], ...fields }  (one atomic update)
async function bulkUpdateWilayas(req, res) {
    try {
        const body = req.body || {};
        const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
        if (!ids.length || ids.length > 100 || ids.some(n => !Number.isInteger(n) || n < 1 || n > 58)) {
            return res.status(400).json({ error: 'قائمة الولايات غير صالحة', message: 'قائمة الولايات غير صالحة', code: 'INVALID_WILAYA_IDS' });
        }
        const built = buildWilayaPayload(body);
        if (built.error) return res.status(400).json(built.error);

        const updated = await db.bulkUpdateWilayas(ids, built.payload);
        res.json({ message: 'تم تحديث الولايات المحددة بنجاح', updated });
    } catch (error) {
        console.error('Error bulk updating wilayas:', error);
        res.status(500).json({ error: 'خطأ في التحديث الجماعي للولايات', message: 'خطأ في التحديث الجماعي للولايات', code: 'WILAYA_BULK_UPDATE_FAILED' });
    }
}

module.exports = {
    getWilayas,
    getWilayaById,
    updateWilayaPrice,
    bulkUpdateWilayas
};
