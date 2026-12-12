/**
 * Iwan Admin Dashboard - Store Settings Page Logic
 */

        const CATEGORY_ICON_GROUPS = [
            {
                label: 'الزراعة والنباتات والحدائق',
                options: [
                    { value: 'fas fa-seedling', text: 'شتلة / بذور (Seedling)' },
                    { value: 'fas fa-leaf', text: 'أوراق نباتات (Leaf)' },
                    { value: 'fas fa-spa', text: 'زهرة / عناية (Spa / Flower)' },
                    { value: 'fas fa-mound', text: 'تربة / محسنات تربة (Soil / Mound)' },
                    { value: 'fas fa-trowel', text: 'مجرفة زراعية (Trowel)' },
                    { value: 'fas fa-bucket', text: 'أصيص / دلو زراعة (Bucket / Pot)' },
                    { value: 'fas fa-jar', text: 'وعاء / أصيص زجاجي (Jar)' },
                    { value: 'fas fa-flask', text: 'أسمدة ومحاليل (Flask)' },
                    { value: 'fas fa-droplet', text: 'ري ومياه (Droplet)' },
                    { value: 'fas fa-spray-can', text: 'مرش / بخاخ نباتات (Spray)' },
                    { value: 'fas fa-toolbox', text: 'عدة ومستلزمات (Toolbox)' },
                    { value: 'fas fa-tree', text: 'أشجار وشجيرات (Tree)' },
                    { value: 'fas fa-wheat-awn', text: 'بذور ومحاصيل (Wheat)' },
                    { value: 'fas fa-clover', text: 'نباتات زينة (Clover)' },
                    { value: 'fas fa-sun', text: 'نباتات خارجية / شمس (Sun)' }
                ]
            },
            {
                label: 'العروض والتسوق العام',
                options: [
                    { value: 'fas fa-tags', text: 'عروض وتخفيضات (Tags)' },
                    { value: 'fas fa-percent', text: 'نسبة خصم (Percent)' },
                    { value: 'fas fa-gift', text: 'هدايا وباقات (Gift)' },
                    { value: 'fas fa-fire', text: 'عروض ساخنة (Fire)' },
                    { value: 'fas fa-bag-shopping', text: 'تسوق (Shopping Bag)' },
                    { value: 'fas fa-box-open', text: 'منتجات متنوعة (Box)' },
                    { value: 'fas fa-star', text: 'مميز (Star)' },
                    { value: 'fas fa-shirt', text: 'أزياء وملابس (Shirt)' },
                    { value: 'fas fa-clock', text: 'ساعات (Clock)' },
                    { value: 'fas fa-couch', text: 'منزل وديكور (Couch)' },
                    { value: 'fas fa-headphones', text: 'إلكترونيات (Headphones)' },
                    { value: 'fas fa-gem', text: 'إكسسوارات (Gem)' }
                ]
            }
        ];

        function updateCategoryIconPreview(selectEl) {
            if (!selectEl) return;
            const previewId = selectEl.dataset.preview;
            const previewEl = previewId ? document.getElementById(previewId) : null;
            if (!previewEl) return;
            const iconClass = (selectEl.value || selectEl.dataset.defaultIcon || 'fas fa-tag').trim();
            previewEl.innerHTML = '';
            const iEl = document.createElement('i');
            iEl.className = iconClass;
            previewEl.appendChild(iEl);
        }

        function populateCategoryIconSelects() {
            document.querySelectorAll('.nav-cat-icon-select').forEach(selectEl => {
                if (selectEl.dataset.populated === 'true') return;
                selectEl.dataset.populated = 'true';

                const defaultOpt = document.createElement('option');
                defaultOpt.value = '';
                defaultOpt.textContent = 'الأيقونة الافتراضية للقسم';
                selectEl.appendChild(defaultOpt);

                CATEGORY_ICON_GROUPS.forEach(group => {
                    const optGroup = document.createElement('optgroup');
                    optGroup.label = group.label;
                    group.options.forEach(opt => {
                        const o = document.createElement('option');
                        o.value = opt.value;
                        o.textContent = opt.text;
                        optGroup.appendChild(o);
                    });
                    selectEl.appendChild(optGroup);
                });

                selectEl.addEventListener('change', () => updateCategoryIconPreview(selectEl));
                updateCategoryIconPreview(selectEl);
            });
        }

        let settingsLoaded = false;

        function setSaveEnabled(enabled) {
            const saveBtn = document.getElementById('saveSettingsBtn');
            if (saveBtn) saveBtn.disabled = !enabled;
        }

        async function loadSettings() {
            populateCategoryIconSelects();
            settingsLoaded = false;
            setSaveEnabled(false);
            try {
                const user = await AdminAuth.verifyAdmin();
                if (!user) return;

                const res = await fetch('/api/admin/settings', { 
                    credentials: 'include',
                    headers: AdminAuth.getHeaders(false)
                });
                if (res.status === 401 || res.status === 403) {
                    window.location.href = '../index.html';
                    return;
                }
                if (!res.ok) throw new Error('فشل تحميل الإعدادات');
                const settings = await res.json();
                if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
                    throw new Error('استجابة الإعدادات غير صالحة');
                }
                {
                    for (const [k, v] of Object.entries(settings)) {
                        const input = document.getElementById(`setting_${k}`);
                        if (input) {
                            if (input.type === 'checkbox') {
                                input.checked = (v === 'true' || v === true);
                            } else {
                                if (input.tagName === 'SELECT' && v) {
                                    const exists = Array.from(input.options).some(o => o.value === String(v));
                                    if (!exists) {
                                        const extra = document.createElement('option');
                                        extra.value = String(v);
                                        extra.textContent = String(v);
                                        input.appendChild(extra);
                                    }
                                }
                                input.value = v || '';
                            }
                        }
                    }

                    if (settings.store_logo) {
                        const preview = document.getElementById('logoPreview');
                        if (preview) {
                            preview.src = settings.store_logo;
                            preview.style.display = 'block';
                        }
                    }
                    if (settings.store_favicon) {
                        const preview = document.getElementById('faviconPreview');
                        if (preview) {
                            preview.src = settings.store_favicon;
                            preview.style.display = 'block';
                        }
                    }
                    if (settings.hero_image_desktop) {
                        const preview = document.getElementById('heroDesktopPreview');
                        if (preview) {
                            preview.src = settings.hero_image_desktop;
                            preview.style.display = 'block';
                        }
                    }
                    if (settings.hero_image_mobile) {
                        const preview = document.getElementById('heroMobilePreview');
                        if (preview) {
                            preview.src = settings.hero_image_mobile;
                            preview.style.display = 'block';
                        }
                    }
                    for (let i = 1; i <= 5; i++) {
                        const selectEl = document.getElementById(`setting_nav_cat_${i}_icon`);
                        if (selectEl) updateCategoryIconPreview(selectEl);
                        const imgUrl = settings[`nav_cat_${i}_image`];
                        const imgPreview = document.getElementById(`navCat${i}ImagePreview`);
                        if (imgPreview) {
                            if (imgUrl) {
                                imgPreview.src = imgUrl;
                                imgPreview.style.display = 'block';
                            } else {
                                imgPreview.src = '';
                                imgPreview.style.display = 'none';
                            }
                        }
                    }
                }
                settingsLoaded = true;
                setSaveEnabled(true);
            } catch (err) {
                console.error('Error loading settings:', err);
                AdminUI.showToast('تعذّر تحميل الإعدادات. تم تعطيل الحفظ لحماية بياناتك، أعد تحميل الصفحة.', 'error', 8000);
            }
        }

        async function uploadSingleMedia(fileInput, targetInputId, previewImgId) {
            const file = fileInput.files && fileInput.files[0];
            if (!file) return;

            // Find matching label to show feedback
            const uploadBtn = document.querySelector(`.upload-btn[for="${fileInput.id}"]`) || fileInput.closest('.upload-btn');
            const originalBtnHtml = uploadBtn ? uploadBtn.innerHTML : '';
            if (uploadBtn) {
                uploadBtn.style.pointerEvents = 'none';
                uploadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> <span>جاري الرفع...</span>';
            }

            const formData = new FormData();
            formData.append('file', file);

            try {
                if (!AdminAuth.csrfToken) {
                    await AdminAuth.fetchCsrfToken();
                }
                const headers = AdminAuth.getHeaders(false);

                const res = await fetch('/api/admin/upload-media', {
                    method: 'POST',
                    credentials: 'include',
                    headers,
                    body: formData
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || data.message || 'فشل رفع الملف');

                const targetInput = document.getElementById(targetInputId);
                if (targetInput) {
                    targetInput.value = data.url;
                }
                const preview = document.getElementById(previewImgId);
                if (preview) {
                    preview.src = data.url;
                    preview.style.display = 'block';
                }

                AdminUI.showToast('تم رفع الصورة بنجاح! ☁️', 'success');
            } catch (err) {
                AdminUI.showToast(err.message, 'error');
            } finally {
                if (uploadBtn) {
                    uploadBtn.style.pointerEvents = '';
                    uploadBtn.innerHTML = originalBtnHtml;
                }
                fileInput.value = '';
            }
        }

        function initMediaUploaders() {
            const logoFileInput = document.getElementById('logoFileInput');
            if (logoFileInput) {
                logoFileInput.addEventListener('change', function() {
                    uploadSingleMedia(this, 'setting_store_logo', 'logoPreview');
                });
            }
            const faviconFileInput = document.getElementById('faviconFileInput');
            if (faviconFileInput) {
                faviconFileInput.addEventListener('change', function() {
                    uploadSingleMedia(this, 'setting_store_favicon', 'faviconPreview');
                });
            }
            const heroDesktopFileInput = document.getElementById('heroDesktopFileInput');
            if (heroDesktopFileInput) {
                heroDesktopFileInput.addEventListener('change', function() {
                    uploadSingleMedia(this, 'setting_hero_image_desktop', 'heroDesktopPreview');
                });
            }
            const heroMobileFileInput = document.getElementById('heroMobileFileInput');
            if (heroMobileFileInput) {
                heroMobileFileInput.addEventListener('change', function() {
                    uploadSingleMedia(this, 'setting_hero_image_mobile', 'heroMobilePreview');
                });
            }
            for (let i = 1; i <= 5; i++) {
                const catFileInput = document.getElementById(`navCat${i}FileInput`);
                if (catFileInput) {
                    catFileInput.addEventListener('change', function() {
                        uploadSingleMedia(this, `setting_nav_cat_${i}_image`, `navCat${i}ImagePreview`);
                    });
                }
                const imgInput = document.getElementById(`setting_nav_cat_${i}_image`);
                if (imgInput) {
                    imgInput.addEventListener('input', function() {
                        const preview = document.getElementById(`navCat${i}ImagePreview`);
                        if (!preview) return;
                        const val = imgInput.value.trim();
                        if (val) {
                            preview.src = val;
                            preview.style.display = 'block';
                        } else {
                            preview.src = '';
                            preview.style.display = 'none';
                        }
                    });
                }
            }

            // Keyboard support for upload labels (Enter / Space)
            document.querySelectorAll('.upload-btn[for]').forEach(lbl => {
                lbl.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        const targetId = lbl.getAttribute('for');
                        const targetInput = document.getElementById(targetId);
                        if (targetInput) targetInput.click();
                    }
                });
            });
        }

        async function saveSettings(e) {
            e.preventDefault();

            if (!settingsLoaded) {
                AdminUI.showToast('لم يتم تحميل الإعدادات بنجاح، لا يمكن الحفظ الآن. أعد تحميل الصفحة.', 'error');
                return;
            }

            // CCP fields are digits only (spaces are ignored); stop early with a clear message if not.
            const ccpValue = (id) => document.getElementById(id).value.replace(/\s+/g, '');
            const ccpFields = [['setting_ccp_account_number', 'رقم الحساب البريدي'], ['setting_ccp_account_key', 'المفتاح'], ['setting_ccp_rip', 'RIP']];
            for (const [id, label] of ccpFields) {
                const v = ccpValue(id);
                if (v && !/^\d+$/.test(v)) {
                    AdminUI.showToast(`حقل "${label}" يجب أن يحتوي على أرقام فقط.`, 'warning');
                    document.getElementById(id).focus();
                    return;
                }
            }

            const btn = document.getElementById('saveSettingsBtn');

            const normalizeSocialUrl = (raw) => {
                const v = String(raw || '').trim();
                if (!v) return '';
                if (/^www\./i.test(v)) return `https://${v}`;
                return v;
            };

            const buildPayload = () => ({
                store_name: document.getElementById('setting_store_name').value.trim(),
                store_currency: document.getElementById('setting_store_currency').value.trim() || 'دج',
                store_logo: document.getElementById('setting_store_logo').value.trim(),
                store_favicon: document.getElementById('setting_store_favicon').value.trim(),
                store_phone: document.getElementById('setting_store_phone').value.trim(),
                store_whatsapp: document.getElementById('setting_store_whatsapp').value.trim(),
                store_email: document.getElementById('setting_store_email').value.trim(),
                store_address: document.getElementById('setting_store_address').value.trim(),
                facebook_url: normalizeSocialUrl(document.getElementById('setting_facebook_url').value),
                instagram_url: normalizeSocialUrl(document.getElementById('setting_instagram_url').value),
                tiktok_url: normalizeSocialUrl(document.getElementById('setting_tiktok_url').value),
                shipping_policy: document.getElementById('setting_shipping_policy').value.trim(),
                return_policy: document.getElementById('setting_return_policy').value.trim(),
                warranty_policy: document.getElementById('setting_warranty_policy').value.trim(),
                enable_cod: document.getElementById('setting_enable_cod').checked ? 'true' : 'false',
                enable_chargily: document.getElementById('setting_enable_chargily').checked ? 'true' : 'false',
                enable_ccp: document.getElementById('setting_enable_ccp').checked ? 'true' : 'false',
                ccp_account_number: ccpValue('setting_ccp_account_number'),
                ccp_account_key: ccpValue('setting_ccp_account_key'),
                ccp_rip: ccpValue('setting_ccp_rip'),
                ccp_account_holder: document.getElementById('setting_ccp_account_holder').value.trim(),
                announcement_bar_text: document.getElementById('setting_announcement_bar_text').value.trim(),
                hero_badge_text: document.getElementById('setting_hero_badge_text').value.trim(),
                hero_title: document.getElementById('setting_hero_title').value.trim(),
                hero_subtitle: document.getElementById('setting_hero_subtitle').value.trim(),
                hero_primary_btn_text: document.getElementById('setting_hero_primary_btn_text').value.trim(),
                hero_primary_btn_url: document.getElementById('setting_hero_primary_btn_url').value.trim(),
                hero_secondary_btn_text: document.getElementById('setting_hero_secondary_btn_text').value.trim(),
                hero_secondary_btn_url: document.getElementById('setting_hero_secondary_btn_url').value.trim(),
                hero_image_desktop: document.getElementById('setting_hero_image_desktop').value.trim(),
                hero_image_mobile: document.getElementById('setting_hero_image_mobile').value.trim(),
                home_categories_title: document.getElementById('setting_home_categories_title').value.trim(),
                home_categories_subtitle: document.getElementById('setting_home_categories_subtitle').value.trim(),
                home_featured_title: document.getElementById('setting_home_featured_title').value.trim(),
                home_featured_subtitle: document.getElementById('setting_home_featured_subtitle').value.trim(),
                nav_home_label: document.getElementById('setting_nav_home_label').value.trim(),
                nav_home_url: document.getElementById('setting_nav_home_url').value.trim(),
                nav_all_label: document.getElementById('setting_nav_all_label').value.trim(),
                nav_all_url: document.getElementById('setting_nav_all_url').value.trim(),
                nav_cat_1_label: document.getElementById('setting_nav_cat_1_label').value.trim(),
                nav_cat_1_url: document.getElementById('setting_nav_cat_1_url').value.trim(),
                nav_cat_1_icon: document.getElementById('setting_nav_cat_1_icon').value.trim(),
                nav_cat_1_image: document.getElementById('setting_nav_cat_1_image').value.trim(),
                nav_cat_2_label: document.getElementById('setting_nav_cat_2_label').value.trim(),
                nav_cat_2_url: document.getElementById('setting_nav_cat_2_url').value.trim(),
                nav_cat_2_icon: document.getElementById('setting_nav_cat_2_icon').value.trim(),
                nav_cat_2_image: document.getElementById('setting_nav_cat_2_image').value.trim(),
                nav_cat_3_label: document.getElementById('setting_nav_cat_3_label').value.trim(),
                nav_cat_3_url: document.getElementById('setting_nav_cat_3_url').value.trim(),
                nav_cat_3_icon: document.getElementById('setting_nav_cat_3_icon').value.trim(),
                nav_cat_3_image: document.getElementById('setting_nav_cat_3_image').value.trim(),
                nav_cat_4_label: document.getElementById('setting_nav_cat_4_label').value.trim(),
                nav_cat_4_url: document.getElementById('setting_nav_cat_4_url').value.trim(),
                nav_cat_4_icon: document.getElementById('setting_nav_cat_4_icon').value.trim(),
                nav_cat_4_image: document.getElementById('setting_nav_cat_4_image').value.trim(),
                nav_cat_5_label: document.getElementById('setting_nav_cat_5_label').value.trim(),
                nav_cat_5_url: document.getElementById('setting_nav_cat_5_url').value.trim(),
                nav_cat_5_icon: document.getElementById('setting_nav_cat_5_icon').value.trim(),
                nav_cat_5_image: document.getElementById('setting_nav_cat_5_image').value.trim(),
                nav_sync_category_cards: document.getElementById('setting_nav_sync_category_cards').checked ? 'true' : 'false',
                facebook_pixel_id: document.getElementById('setting_facebook_pixel_id').value.trim(),
                tiktok_pixel_id: document.getElementById('setting_tiktok_pixel_id').value.trim(),
                google_analytics_id: document.getElementById('setting_google_analytics_id').value.trim(),
                snapchat_pixel_id: document.getElementById('setting_snapchat_pixel_id').value.trim(),
                google_client_id: document.getElementById('setting_google_client_id').value.trim(),
                telegram_bot_token: document.getElementById('setting_telegram_bot_token').value.trim(),
                telegram_chat_id: document.getElementById('setting_telegram_chat_id').value.trim(),
                telegram_notifications_enabled: document.getElementById('setting_telegram_notifications_enabled').checked ? 'true' : 'false'
            });

            try {
                const payload = buildPayload();
                if (payload.enable_cod === 'false' && payload.enable_chargily === 'false' && payload.enable_ccp === 'false') {
                    AdminUI.showToast('يجب تفعيل طريقة دفع واحدة على الأقل.', 'warning');
                    return;
                }
                btn.disabled = true;
                btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري الحفظ...';
                const res = await fetch('/api/admin/settings', {
                    method: 'PUT',
                    credentials: 'include',
                    headers: AdminAuth.getHeaders(true),
                    body: JSON.stringify(payload)
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.error || data.message || 'فشل حفظ الإعدادات');

                AdminUI.showToast('تم حفظ كافة الإعدادات بنجاح! ⚙️', 'success');
            } catch (err) {
                AdminUI.showToast(err.message, 'error');
            } finally {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-save"></i> حفظ كافة التغييرات والإعدادات';
            }
        }

        async function testTelegramNotification() {
            const btn = document.getElementById('testTelegramBtn');
            const botToken = document.getElementById('setting_telegram_bot_token').value.trim();
            const chatId = document.getElementById('setting_telegram_chat_id').value.trim();

            if (!botToken || !chatId) {
                AdminUI.showToast('يرجى إدخال رمز البوت (Bot Token) ومعرّف المحادثة (Chat ID) أولاً', 'warning');
                return;
            }

            btn.disabled = true;
            btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> جاري إرسال الاختبار...';

            try {
                const res = await fetch('/api/admin/test-telegram', {
                    method: 'POST',
                    credentials: 'include',
                    headers: AdminAuth.getHeaders(true),
                    body: JSON.stringify({ botToken, chatId })
                });

                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'فشل إرسال رسالة الاختبار');

                AdminUI.showToast(data.message || 'تم إرسال رسالة الاختبار بنجاح! تفقد تطبيق تيليجرام 📱', 'success');
            } catch (err) {
                AdminUI.showToast(err.message, 'error');
            } finally {
                btn.disabled = false;
                btn.innerHTML = '<i class="fas fa-paper-plane"></i> اختبار الإرسال الفوري للتيليجرام';
            }
        }

        function clearNavCatImage(index) {
            const idx = Number(index);
            const imgInput = document.getElementById(`setting_nav_cat_${idx}_image`);
            const preview = document.getElementById(`navCat${idx}ImagePreview`);
            if (imgInput) imgInput.value = '';
            if (preview) {
                preview.src = '';
                preview.style.display = 'none';
            }
        }

        function resetStorefrontUiFields() {
            const uiFieldIds = [
                'setting_hero_badge_text', 'setting_hero_title', 'setting_hero_subtitle',
                'setting_hero_primary_btn_text', 'setting_hero_primary_btn_url',
                'setting_hero_secondary_btn_text', 'setting_hero_secondary_btn_url',
                'setting_hero_image_desktop', 'setting_hero_image_mobile',
                'setting_home_categories_title', 'setting_home_categories_subtitle',
                'setting_home_featured_title', 'setting_home_featured_subtitle',
                'setting_nav_home_label', 'setting_nav_home_url',
                'setting_nav_all_label', 'setting_nav_all_url',
                'setting_nav_cat_1_label', 'setting_nav_cat_1_url', 'setting_nav_cat_1_icon', 'setting_nav_cat_1_image',
                'setting_nav_cat_2_label', 'setting_nav_cat_2_url', 'setting_nav_cat_2_icon', 'setting_nav_cat_2_image',
                'setting_nav_cat_3_label', 'setting_nav_cat_3_url', 'setting_nav_cat_3_icon', 'setting_nav_cat_3_image',
                'setting_nav_cat_4_label', 'setting_nav_cat_4_url', 'setting_nav_cat_4_icon', 'setting_nav_cat_4_image',
                'setting_nav_cat_5_label', 'setting_nav_cat_5_url', 'setting_nav_cat_5_icon', 'setting_nav_cat_5_image'
            ];
            uiFieldIds.forEach(id => {
                const el = document.getElementById(id);
                if (el) el.value = '';
            });
            document.querySelectorAll('.nav-cat-icon-select').forEach(updateCategoryIconPreview);
            [
                'heroDesktopPreview', 'heroMobilePreview',
                'navCat1ImagePreview', 'navCat2ImagePreview', 'navCat3ImagePreview', 'navCat4ImagePreview', 'navCat5ImagePreview'
            ].forEach(id => {
                const img = document.getElementById(id);
                if (img) {
                    img.src = '';
                    img.style.display = 'none';
                }
            });
            const syncCb = document.getElementById('setting_nav_sync_category_cards');
            if (syncCb) syncCb.checked = true;
            AdminUI.showToast('تم تفريغ الحقول لاستعادة النصوص الافتراضية. اضغط "حفظ كافة التغييرات" للتأكيد.', 'info');
        }

        document.addEventListener('DOMContentLoaded', () => {
            populateCategoryIconSelects();
            loadSettings();
            initMediaUploaders();
        });

// Expose admin settings functions globally for data-action delegation
window.loadSettings = loadSettings;
window.uploadSingleMedia = uploadSingleMedia;
window.saveSettings = saveSettings;
window.testTelegramNotification = testTelegramNotification;
window.resetStorefrontUiFields = resetStorefrontUiFields;
window.clearNavCatImage = clearNavCatImage;
