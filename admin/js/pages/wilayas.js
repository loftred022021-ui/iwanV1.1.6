/**
 * Iwan Admin Dashboard - 58 Wilayas Delivery Pricing & Status Management
 */

let allWilayasData = [];
let filteredWilayasData = [];
const selectedWilayaIds = new Set();
const dirtyWilayaIds = new Set();
// Unsaved edits survive re-rendering (search / filter / failed saves)
const wilayaDrafts = new Map();

function wilayaFieldValues(w) {
    const draft = wilayaDrafts.get(Number(w.id)) || {};
    return {
        home: draft.home !== undefined ? draft.home : Number(w.home_delivery_price || 0),
        desk: draft.desk !== undefined ? draft.desk : Number(w.desk_delivery_price || 0),
        time: draft.time !== undefined ? draft.time : (w.delivery_time_days || '2-4 أيام'),
        active: draft.active !== undefined ? draft.active : (w.is_active !== false && w.is_active !== 0)
    };
}

function setWilayaDraft(id, field, value) {
    const numId = Number(id);
    const draft = wilayaDrafts.get(numId) || {};
    draft[field] = value;
    wilayaDrafts.set(numId, draft);
}

document.addEventListener('DOMContentLoaded', async () => {
    const user = await AdminAuth.verifyAdmin();
    if (!user) return;

    const searchInput = document.getElementById('wilayaSearchInput');
    if (searchInput) {
        searchInput.addEventListener('input', AdminTable.debounce(applyWilayaFilters, 180));
    }

    const statusFilter = document.getElementById('wilayaStatusFilter');
    if (statusFilter) {
        statusFilter.addEventListener('change', applyWilayaFilters);
    }

    const selectAllCb = document.getElementById('selectAllWilayasCheckbox');
    if (selectAllCb) {
        selectAllCb.addEventListener('change', () => {
            filteredWilayasData.forEach(w => {
                if (selectAllCb.checked) {
                    selectedWilayaIds.add(Number(w.id));
                } else {
                    selectedWilayaIds.delete(Number(w.id));
                }
            });
            document.querySelectorAll('.wilaya-row-select').forEach(cb => {
                cb.checked = selectAllCb.checked;
            });
            updateBulkTargetCount();
        });
    }

    await loadAdminWilayas();
});

async function loadAdminWilayas() {
    const tbody = document.getElementById('wilayas-tbody');
    try {
        const res = await fetch('/api/wilayas', {
            credentials: 'include',
            headers: AdminAuth.getHeaders(false)
        });
        if (!res.ok) throw new Error('فشل جلب قائمة الولايات');
        const data = await res.json();
        allWilayasData = Array.isArray(data) ? data : [];
        dirtyWilayaIds.clear();
        wilayaDrafts.clear();
        updateDirtyUi();
        updateWilayaStats();
        applyWilayaFilters();
    } catch (err) {
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: #ef4444; padding: 24px;">خطأ: ${AdminTable.escapeHtml(err.message)}</td></tr>`;
        }
        AdminUI.showToast(err.message, 'error');
    }
}

function updateWilayaStats() {
    const total = allWilayasData.length;
    const activeList = allWilayasData.filter(w => w.is_active !== false && w.is_active !== 0);
    const activeCount = activeList.length;
    const inactiveCount = total - activeCount;
    const avgHome = activeCount > 0
        ? Math.round(activeList.reduce((sum, w) => sum + Number(w.home_delivery_price || 0), 0) / activeCount)
        : 0;

    const elTotal = document.getElementById('statTotalWilayas');
    const elActive = document.getElementById('statActiveWilayas');
    const elInactive = document.getElementById('statInactiveWilayas');
    const elAvg = document.getElementById('statAvgHomePrice');
    if (elTotal) elTotal.textContent = String(total);
    if (elActive) elActive.textContent = String(activeCount);
    if (elInactive) elInactive.textContent = String(inactiveCount);
    if (elAvg) elAvg.textContent = `${avgHome.toLocaleString()} دج`;
}

function applyWilayaFilters() {
    const q = (document.getElementById('wilayaSearchInput')?.value || '').trim().toLowerCase();
    const status = document.getElementById('wilayaStatusFilter')?.value || 'all';

    filteredWilayasData = allWilayasData.filter(w => {
        const isActive = w.is_active !== false && w.is_active !== 0;
        if (status === 'active' && !isActive) return false;
        if (status === 'inactive' && isActive) return false;
        if (!q) return true;
        const codeStr = String(w.code || w.id).padStart(2, '0');
        return codeStr.includes(q) ||
            String(w.id).includes(q) ||
            String(w.name_ar || '').toLowerCase().includes(q) ||
            String(w.name_fr || '').toLowerCase().includes(q);
    });

    renderWilayasTable();
}

function resetWilayaFilters() {
    const searchEl = document.getElementById('wilayaSearchInput');
    const statusEl = document.getElementById('wilayaStatusFilter');
    if (searchEl) searchEl.value = '';
    if (statusEl) statusEl.value = 'all';
    applyWilayaFilters();
}

function updateBulkTargetCount() {
    const countEl = document.getElementById('bulkTargetCount');
    if (!countEl) return;
    const count = selectedWilayaIds.size > 0 ? selectedWilayaIds.size : filteredWilayasData.length;
    countEl.textContent = String(count);
}

function updateDirtyUi() {
    const badge = document.getElementById('dirtyCountBadge');
    const saveAllBtn = document.getElementById('saveAllDirtyBtn');
    if (badge) badge.textContent = String(dirtyWilayaIds.size);
    if (saveAllBtn) saveAllBtn.disabled = dirtyWilayaIds.size === 0;
}

function markWilayaDirty(id) {
    const numId = Number(id);
    dirtyWilayaIds.add(numId);
    const row = document.getElementById(`wilaya-row-${numId}`);
    if (row) row.classList.add('is-dirty');
    const saveBtn = document.getElementById(`save-wilaya-btn-${numId}`);
    if (saveBtn) saveBtn.classList.add('has-changes');
    updateDirtyUi();
}

function renderWilayasTable() {
    const tbody = document.getElementById('wilayas-tbody');
    if (!tbody) return;

    if (!filteredWilayasData.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align: center; padding: 30px; color: var(--light-text, #64748b);">لا توجد ولايات مطابقة لمعايير البحث</td></tr>';
        updateBulkTargetCount();
        return;
    }

    tbody.innerHTML = filteredWilayasData.map(w => {
        const isActive = w.is_active !== false && w.is_active !== 0;
        const isSelected = selectedWilayaIds.has(Number(w.id));
        const isDirty = dirtyWilayaIds.has(Number(w.id));
        const codeStr = AdminTable.escapeHtml(String(w.code || w.id).padStart(2, '0'));
        const nameAr = AdminTable.escapeHtml(w.name_ar || '');
        const nameFr = AdminTable.escapeHtml(w.name_fr || '');
        const fv = wilayaFieldValues(w);
        const duration = AdminTable.escapeHtml(fv.time);

        return `
            <tr id="wilaya-row-${w.id}" data-wilaya-id="${w.id}" class="${isActive ? '' : 'wilaya-disabled-row'} ${isDirty ? 'is-dirty' : ''}">
                <td data-label="تحديد" class="td-center">
                    <input type="checkbox" class="wilaya-row-select" data-id="${w.id}" ${isSelected ? 'checked' : ''} aria-label="تحديد ${nameAr}">
                </td>
                <td data-label="الرمز">
                    <span class="wilaya-code-badge">${codeStr}</span>
                </td>
                <td data-label="الولاية">
                    <div class="wilaya-name-stack">
                        <strong>${nameAr}</strong>
                        <small>${nameFr}</small>
                    </div>
                </td>
                <td data-label="سعر المنزل (دج)">
                    <input type="number" class="admin-input wilaya-table-input" id="home-price-${w.id}" data-wilaya-field="home" data-id="${w.id}" min="0" step="50" value="${Number(fv.home)}">
                </td>
                <td data-label="سعر المكتب (دج)">
                    <input type="number" class="admin-input wilaya-table-input" id="desk-price-${w.id}" data-wilaya-field="desk" data-id="${w.id}" min="0" step="50" value="${Number(fv.desk)}">
                </td>
                <td data-label="مدة التوصيل">
                    <input type="text" class="admin-input wilaya-table-input wilaya-duration-input" id="delivery-time-${w.id}" data-wilaya-field="time" data-id="${w.id}" maxlength="50" value="${duration}">
                </td>
                <td data-label="الحالة" class="td-center">
                    <label class="switch" title="${isActive ? 'تعطيل الولاية' : 'تفعيل الولاية'}">
                        <input type="checkbox" id="active-toggle-${w.id}" data-wilaya-toggle="true" data-id="${w.id}" ${isActive ? 'checked' : ''}>
                        <span class="slider"></span>
                    </label>
                </td>
                <td data-label="حفظ" class="td-center">
                    <button type="button" id="save-wilaya-btn-${w.id}" data-action="saveSingleWilaya" data-args="${w.id}" class="btn btn-primary btn-sm wilaya-save-btn ${isDirty ? 'has-changes' : ''}" title="حفظ تعديلات الولاية">
                        <i class="fas fa-save"></i> حفظ
                    </button>
                </td>
            </tr>
        `;
    }).join('');

    bindWilayaRowEvents(tbody);
    const selectAllCb = document.getElementById('selectAllWilayasCheckbox');
    if (selectAllCb) {
        const allChecked = filteredWilayasData.length > 0 && filteredWilayasData.every(w => selectedWilayaIds.has(Number(w.id)));
        selectAllCb.checked = allChecked;
    }
    updateBulkTargetCount();
}

function bindWilayaRowEvents(tbody) {
    tbody.querySelectorAll('.wilaya-row-select').forEach(cb => {
        cb.addEventListener('change', () => {
            const id = Number(cb.dataset.id);
            if (cb.checked) selectedWilayaIds.add(id);
            else selectedWilayaIds.delete(id);
            updateBulkTargetCount();
        });
    });

    tbody.querySelectorAll('[data-wilaya-field]').forEach(input => {
        input.addEventListener('input', () => {
            const field = input.dataset.wilayaField;
            setWilayaDraft(input.dataset.id, field, field === 'time' ? input.value : Number(input.value));
            markWilayaDirty(input.dataset.id);
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveSingleWilaya(Number(input.dataset.id));
            }
        });
    });

    tbody.querySelectorAll('[data-wilaya-toggle="true"]').forEach(toggle => {
        toggle.addEventListener('change', () => {
            saveSingleWilaya(Number(toggle.dataset.id), { toggleOnly: true });
        });
    });
}

function readRowPayload(id, options = {}) {
    const numId = Number(id);
    const item = allWilayasData.find(w => Number(w.id) === numId);
    if (!item) return { error: 'الولاية غير موجودة في القائمة الحالية' };

    // The DOM is the source of truth for visible rows; hidden rows fall back to the stored draft.
    const base = wilayaFieldValues(item);
    const homeInput = document.getElementById(`home-price-${numId}`);
    const deskInput = document.getElementById(`desk-price-${numId}`);
    const timeInput = document.getElementById(`delivery-time-${numId}`);
    const activeToggle = document.getElementById(`active-toggle-${numId}`);

    const homePrice = Number(homeInput ? homeInput.value : base.home);
    const deskPrice = Number(deskInput ? deskInput.value : base.desk);
    const deliveryTime = String(timeInput ? timeInput.value : base.time).trim();
    const isActive = activeToggle ? Boolean(activeToggle.checked) : base.active;

    if (options.toggleOnly) {
        return { payload: { is_active: isActive } };
    }

    if (!Number.isFinite(homePrice) || homePrice < 0) {
        return { error: 'يرجى إدخال سعر توصيل للمنزل صالح (0 أو أكثر)' };
    }
    if (!Number.isFinite(deskPrice) || deskPrice < 0) {
        return { error: 'يرجى إدخال سعر استلام من المكتب صالح (0 أو أكثر)' };
    }
    if (!deliveryTime) {
        return { error: 'يرجى إدخال مدة التوصيل للولاية' };
    }

    return {
        payload: {
            home_delivery_price: Math.round(homePrice),
            desk_delivery_price: Math.round(deskPrice),
            delivery_time_days: deliveryTime.slice(0, 50),
            is_active: isActive
        }
    };
}

async function sendWilayaUpdate(id, payload) {
    const res = await fetch(`/api/wilayas/${id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: AdminAuth.getHeaders(true),
        body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(data.error || data.message || 'فشل تحديث بيانات الولاية');
    }
    return data;
}

async function saveSingleWilaya(id, options = {}) {
    const numId = Number(id);
    const parsed = readRowPayload(numId, options);
    if (parsed.error) {
        AdminUI.showToast(parsed.error, 'warning');
        return false;
    }

    const saveBtn = document.getElementById(`save-wilaya-btn-${numId}`);
    if (saveBtn && !options.silent) {
        AdminUI.setButtonLoading(saveBtn, true, 'حفظ...');
    }

    try {
        await sendWilayaUpdate(numId, parsed.payload);

        const item = allWilayasData.find(w => Number(w.id) === numId);
        if (item) {
            if (parsed.payload.home_delivery_price !== undefined) item.home_delivery_price = parsed.payload.home_delivery_price;
            if (parsed.payload.desk_delivery_price !== undefined) item.desk_delivery_price = parsed.payload.desk_delivery_price;
            if (parsed.payload.delivery_time_days !== undefined) item.delivery_time_days = parsed.payload.delivery_time_days;
            if (parsed.payload.is_active !== undefined) item.is_active = parsed.payload.is_active;
        }

        const draft = wilayaDrafts.get(numId);
        if (options.toggleOnly) {
            if (draft) delete draft.active;
        } else {
            wilayaDrafts.delete(numId);
            dirtyWilayaIds.delete(numId);
        }
        updateDirtyUi();
        updateWilayaStats();

        const row = document.getElementById(`wilaya-row-${numId}`);
        if (row) {
            if (!options.toggleOnly) row.classList.remove('is-dirty');
            if (parsed.payload.is_active !== undefined) row.classList.toggle('wilaya-disabled-row', !parsed.payload.is_active);
        }
        if (saveBtn && !options.toggleOnly) saveBtn.classList.remove('has-changes');

        if (!options.silent) {
            const wilayaLabel = item ? item.name_ar : `#${numId}`;
            AdminUI.showToast(`تم حفظ إعدادات التوصيل لولاية ${wilayaLabel} بنجاح`, 'success');
        }
        return true;
    } catch (err) {
        if (options.toggleOnly) {
            const item = allWilayasData.find(w => Number(w.id) === numId);
            const toggle = document.getElementById(`active-toggle-${numId}`);
            if (item && toggle) {
                toggle.checked = item.is_active !== false && item.is_active !== 0;
            }
        }
        AdminUI.showToast(err.message, 'error');
        return false;
    } finally {
        if (saveBtn && !options.silent) {
            AdminUI.setButtonLoading(saveBtn, false);
        }
    }
}

async function saveAllDirtyWilayas() {
    const ids = Array.from(dirtyWilayaIds);
    if (!ids.length) return;

    const btn = document.getElementById('saveAllDirtyBtn');
    AdminUI.setButtonLoading(btn, true, 'جاري الحفظ...');

    let successCount = 0;
    const failedNames = [];
    for (const id of ids) {
        const ok = await saveSingleWilaya(id, { silent: true });
        if (ok) {
            successCount++;
        } else {
            const item = allWilayasData.find(w => Number(w.id) === Number(id));
            failedNames.push(item ? item.name_ar : `#${id}`);
        }
    }

    AdminUI.setButtonLoading(btn, false);
    updateDirtyUi();
    if (!failedNames.length) {
        AdminUI.showToast(`تم حفظ تعديلات ${successCount} ولاية بنجاح ✅`, 'success');
    } else {
        AdminUI.showToast(`تم حفظ ${successCount} من أصل ${ids.length}. لم تُحفظ: ${failedNames.slice(0, 5).join('، ')}${failedNames.length > 5 ? '…' : ''}`, 'warning', 7000);
    }
    // Drafts keep the unsaved values of failed rows, so re-rendering loses nothing.
    renderWilayasTable();
}

async function applyBulkWilayasUpdate() {
    const homeRaw = document.getElementById('bulkHomePrice')?.value.trim();
    const deskRaw = document.getElementById('bulkDeskPrice')?.value.trim();
    const timeRaw = document.getElementById('bulkDeliveryTime')?.value.trim();
    const statusRaw = document.getElementById('bulkStatus')?.value;

    const payload = {};
    if (homeRaw !== '') {
        const h = Number(homeRaw);
        if (!Number.isFinite(h) || h < 0) {
            AdminUI.showToast('سعر التوصيل للمنزل غير صالح', 'warning');
            return;
        }
        payload.home_delivery_price = Math.round(h);
    }
    if (deskRaw !== '') {
        const d = Number(deskRaw);
        if (!Number.isFinite(d) || d < 0) {
            AdminUI.showToast('سعر التوصيل للمكتب غير صالح', 'warning');
            return;
        }
        payload.desk_delivery_price = Math.round(d);
    }
    if (timeRaw) {
        payload.delivery_time_days = timeRaw.slice(0, 50);
    }
    if (statusRaw === 'active') payload.is_active = true;
    else if (statusRaw === 'inactive') payload.is_active = false;

    if (!Object.keys(payload).length) {
        AdminUI.showToast('يرجى إدخال قيمة واحدة على الأقل للتعديل الجماعي', 'warning');
        return;
    }

    const targets = selectedWilayaIds.size > 0
        ? allWilayasData.filter(w => selectedWilayaIds.has(Number(w.id)))
        : [...filteredWilayasData];

    if (!targets.length) {
        AdminUI.showToast('لا توجد ولايات مستهدفة للتحديث', 'warning');
        return;
    }

    const visibleIds = new Set(filteredWilayasData.map(w => Number(w.id)));
    const hiddenCount = targets.filter(w => !visibleIds.has(Number(w.id))).length;
    const hiddenNote = hiddenCount > 0 ? ` (منها ${hiddenCount} غير ظاهرة بسبب الفلترة)` : '';

    const confirmed = await AdminUI.confirm(
        `سيتم تطبيق التعديل الجماعي على ${targets.length} ولاية${hiddenNote}. هل ترغب بالمتابعة؟`,
        'تأكيد التعديل الجماعي'
    );
    if (!confirmed) return;

    const btn = document.getElementById('applyBulkWilayasBtn');
    AdminUI.setButtonLoading(btn, true, 'جاري التطبيق...');

    try {
        const res = await fetch('/api/wilayas/bulk', {
            method: 'PUT',
            credentials: 'include',
            headers: AdminAuth.getHeaders(true),
            body: JSON.stringify({ ids: targets.map(w => Number(w.id)), ...payload })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || data.message || 'فشل التحديث الجماعي');

        for (const w of targets) {
            if (payload.home_delivery_price !== undefined) w.home_delivery_price = payload.home_delivery_price;
            if (payload.desk_delivery_price !== undefined) w.desk_delivery_price = payload.desk_delivery_price;
            if (payload.delivery_time_days !== undefined) w.delivery_time_days = payload.delivery_time_days;
            if (payload.is_active !== undefined) w.is_active = payload.is_active;
            // bulk values replace any unsaved draft of the touched fields
            const draft = wilayaDrafts.get(Number(w.id));
            if (draft) {
                if (payload.home_delivery_price !== undefined) delete draft.home;
                if (payload.desk_delivery_price !== undefined) delete draft.desk;
                if (payload.delivery_time_days !== undefined) delete draft.time;
                if (payload.is_active !== undefined) delete draft.active;
                if (!Object.keys(draft).length) {
                    wilayaDrafts.delete(Number(w.id));
                    dirtyWilayaIds.delete(Number(w.id));
                }
            }
        }
        selectedWilayaIds.clear();
        const selectAllCb = document.getElementById('selectAllWilayasCheckbox');
        if (selectAllCb) selectAllCb.checked = false;
        updateDirtyUi();
        updateWilayaStats();
        applyWilayaFilters();
        AdminUI.showToast(`تم تحديث ${Number(data.updated) || targets.length} ولاية بنجاح 🚚`, 'success');
    } catch (err) {
        AdminUI.showToast(err.message, 'error');
    } finally {
        AdminUI.setButtonLoading(btn, false);
    }
}

window.loadAdminWilayas = loadAdminWilayas;
window.resetWilayaFilters = resetWilayaFilters;
window.saveSingleWilaya = saveSingleWilaya;
window.saveAllDirtyWilayas = saveAllDirtyWilayas;
window.applyBulkWilayasUpdate = applyBulkWilayasUpdate;
