/**
 * Iwan - نظام الترجمة خفيف الوزن (Lightweight i18n - Vanilla JS)
 */

window.I18n = {
    currentLang: localStorage.getItem('iwan_lang') || 'ar',
    cache: {},

    /**
     * جلب ملف الترجمة
     */
    async loadDictionary(lang) {
        const targetLang = lang || this.currentLang || 'ar';
        if (this.cache[targetLang]) return this.cache[targetLang];
        if (this._loadingPromises && this._loadingPromises[targetLang]) {
            return this._loadingPromises[targetLang];
        }
        if (!this._loadingPromises) this._loadingPromises = {};

        this._loadingPromises[targetLang] = (async () => {
            try {
                const res = await fetch(`/locales/${targetLang}.json`);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const dict = await res.json();
                this.cache[targetLang] = dict;
                return dict;
            } catch (err) {
                console.warn(`Could not load /locales/${targetLang}.json:`, err);
                return null;
            } finally {
                delete this._loadingPromises[targetLang];
            }
        })();

        return this._loadingPromises[targetLang];
    },

    /**
     * استخراج القيمة من مسار مفاتيح متداخلة (e.g. 'nav.home')
     */
    getValue(dict, keyPath) {
        if (!dict || !keyPath) return null;
        const keys = String(keyPath).split('.');
        let val = dict;
        for (const k of keys) {
            if (val && typeof val === 'object' && val[k] !== undefined) {
                val = val[k];
            } else {
                return null;
            }
        }
        return val;
    },

    /**
     * ترجمة فورية لمفتاح معين مع نص بديل افتراضي
     */
    t(keyPath, defaultValue = '') {
        const dict = this.cache[this.currentLang];
        if (!dict) return defaultValue || keyPath;
        const val = this.getValue(dict, keyPath);
        return val !== null && val !== undefined ? val : (defaultValue || keyPath);
    },

    /**
     * الحصول على معرف التوطين (Locale code) المناسب للغة الحالية
     */
    getLocale() {
        const lang = this.currentLang || 'ar';
        if (lang === 'fr') return 'fr-FR';
        if (lang === 'en') return 'en-US';
        return 'ar-DZ';
    },

    /**
     * تنسيق التاريخ حسب اللغة الحالية
     */
    formatDate(date, options) {
        if (!date) return '';
        const d = (date instanceof Date) ? date : new Date(date);
        if (isNaN(d.getTime())) return '';
        return d.toLocaleDateString(this.getLocale(), options);
    },

    /**
     * تنسيق الأرقام حسب اللغة الحالية
     */
    formatNumber(num, options) {
        const n = Number(num);
        if (isNaN(n)) return '';
        return n.toLocaleString(this.getLocale(), options);
    },

    /**
     * ترجمة عناصر الصفحة أو حاوية محددة (data-i18n, data-i18n-placeholder, data-i18n-title)
     */
    async translatePage(targetRoot) {
        const root = (targetRoot && targetRoot.querySelectorAll) ? targetRoot : document;
        const dict = await this.loadDictionary(this.currentLang);
        if (!dict) return;

        // تحديث النصوص ذات سمة data-i18n
        root.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            if (key) {
                const val = this.getValue(dict, key);
                if (val !== null && val !== undefined) {
                    if (el.tagName === 'META') {
                        if (el.getAttribute('content') !== val) el.setAttribute('content', val);
                    } else if (el.tagName === 'INPUT' && ('value' in el) && ['button', 'submit'].includes(el.type)) {
                        if (el.value !== val) el.value = val;
                    } else if (el.tagName === 'IMG') {
                        if (el.alt !== val) el.alt = val;
                    } else {
                        const strVal = String(val);
                        // تجنب إعادة كتابة innerHTML إذا لم تتغير القيمة لمنع Layout Thrashing و Style recalculations
                        if (strVal.includes('<')) {
                            if (el.innerHTML !== strVal) el.innerHTML = strVal;
                        } else {
                            if (el.textContent !== strVal) el.textContent = strVal;
                        }
                    }
                }
            }
        });

        // تحديث النصوص ذات سمة data-i18n-placeholder
        root.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            if (key) {
                const val = this.getValue(dict, key);
                if (val !== null && val !== undefined && el.placeholder !== val) {
                    el.placeholder = val;
                }
            }
        });

        // تحديث النصوص ذات سمة data-i18n-title
        root.querySelectorAll('[data-i18n-title]').forEach(el => {
            const key = el.getAttribute('data-i18n-title');
            if (key) {
                const val = this.getValue(dict, key);
                if (val !== null && val !== undefined && el.title !== val) {
                    el.title = val;
                }
            }
        });

        root.querySelectorAll('[data-i18n-aria-label]').forEach(el => {
            const key = el.getAttribute('data-i18n-aria-label');
            const val = key ? this.getValue(dict, key) : null;
            if (val !== null && val !== undefined && el.getAttribute('aria-label') !== val) {
                el.setAttribute('aria-label', val);
            }
        });
    },

    /**
     * تغيير لغة المتجر وتحديث كافة النصوص والاتجاه (RTL / LTR)
     */
    async setLanguage(lang) {
        if (!['ar', 'fr', 'en'].includes(lang)) lang = 'ar';
        this.currentLang = lang;
        localStorage.setItem('iwan_lang', lang);

        const dict = await this.loadDictionary(lang);
        if (!dict) return;

        // ضبط الاتجاه واللغة
        const dir = dict.dir || (lang === 'ar' ? 'rtl' : 'ltr');
        document.documentElement.lang = lang;
        document.documentElement.dir = dir;
        if (document.body) document.body.dir = dir;

        // ترجمة كافة العناصر في الصفحة
        await this.translatePage(document);

        // مزامنة محدد اللغة
        const langData = {
            'ar': { name: 'العربية', flag: 'dz' },
            'fr': { name: 'Français', flag: 'fr' },
            'en': { name: 'English', flag: 'gb' }
        };
        const current = langData[lang] || langData['ar'];
        
        document.querySelectorAll('.custom-lang-dropdown').forEach(dropdown => {
            const currentEl = dropdown.querySelector('.lang-current');
            if (currentEl) {
                currentEl.innerHTML = `
                    <img src="/images/flags/${current.flag}.svg" alt="${current.name} flag" width="20" height="15" style="border-radius:2px; object-fit:cover;">
                    <span>${current.name}</span>
                    <i class="fas fa-chevron-down" style="font-size: 0.7em; margin-inline-start: 4px;"></i>
                `;
            }
            dropdown.querySelectorAll('li').forEach(li => {
                li.classList.remove('active');
                li.setAttribute('aria-selected', 'false');
                if (li.getAttribute('data-lang') === lang) {
                    li.classList.add('active');
                    li.setAttribute('aria-selected', 'true');
                }
            });
        });

        document.dispatchEvent(new CustomEvent('languageChanged', { detail: { lang, dir, dict } }));
        window.dispatchEvent(new CustomEvent('languageChanged', { detail: { lang, dir, dict } }));
        if (window.ShopLayout && typeof window.ShopLayout.updateSearchPlaceholders === 'function') {
            window.ShopLayout.updateSearchPlaceholders();
        }
    },

    /**
     * إدراج أداة اختيار اللغة في الهيدر تلقائياً
     */
    setupLanguageSwitchers() {
        const userActionsList = document.querySelectorAll('.user-actions');
        
        const langData = {
            'ar': { name: 'العربية', flag: 'dz' },
            'fr': { name: 'Français', flag: 'fr' },
            'en': { name: 'English', flag: 'gb' }
        };

        userActionsList.forEach(container => {
            if (!container.querySelector('.lang-switcher-wrap')) {
                const wrap = document.createElement('div');
                wrap.className = 'lang-switcher-wrap custom-lang-dropdown';
                
                const current = langData[this.currentLang] || langData['ar'];
                
                wrap.innerHTML = `
                    <div class="lang-current" tabindex="0" role="button" aria-haspopup="listbox" aria-expanded="false" data-i18n-aria-label="nav.select_language" aria-label="${this.t('nav.select_language', 'اختر اللغة')}">
                        <img src="/images/flags/${current.flag}.svg" alt="${current.name} flag" width="20" height="15" style="border-radius:2px; object-fit:cover;">
                        <span>${current.name}</span>
                        <i class="fas fa-chevron-down" style="font-size: 0.7em; margin-inline-start: 4px;"></i>
                    </div>
                    <ul class="lang-options" role="listbox">
                        ${Object.keys(langData).map(code => `
                            <li data-lang="${code}" class="${code === this.currentLang ? 'active' : ''}" role="option" aria-selected="${code === this.currentLang}">
                                <img src="/images/flags/${langData[code].flag}.svg" alt="${langData[code].name} flag" width="20" height="15" style="border-radius:2px; object-fit:cover;">
                                <span>${langData[code].name}</span>
                            </li>
                        `).join('')}
                    </ul>
                `;

                // Add event listeners
                const currentEl = wrap.querySelector('.lang-current');
                const optionsEl = wrap.querySelector('.lang-options');
                const optionItems = wrap.querySelectorAll('li');

                currentEl.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const isOpen = optionsEl.classList.contains('show');
                    document.querySelectorAll('.lang-options').forEach(opt => {
                        opt.classList.remove('show');
                        opt.previousElementSibling.setAttribute('aria-expanded', 'false');
                    });
                    if (!isOpen) {
                        optionsEl.classList.add('show');
                        currentEl.setAttribute('aria-expanded', 'true');
                    }
                });

                optionItems.forEach(item => {
                    item.addEventListener('click', () => {
                        const langCode = item.getAttribute('data-lang');
                        this.setLanguage(langCode);
                        optionsEl.classList.remove('show');
                        currentEl.setAttribute('aria-expanded', 'false');
                    });
                });

                document.addEventListener('click', () => {
                    optionsEl.classList.remove('show');
                    currentEl.setAttribute('aria-expanded', 'false');
                });

                container.insertBefore(wrap, container.firstChild);
            }
        });
    }
};

// تشغيل التهيئة فور تحميل الـ DOM
document.addEventListener('DOMContentLoaded', async () => {
    window.I18n.setupLanguageSwitchers();
    if (window.I18n.currentLang && window.I18n.currentLang !== 'ar') {
        await window.I18n.setLanguage(window.I18n.currentLang);
    } else {
        const notifyReady = () => {
            document.dispatchEvent(new CustomEvent('i18nLoaded', { detail: { lang: 'ar' } }));
            window.dispatchEvent(new CustomEvent('i18nLoaded', { detail: { lang: 'ar' } }));
        };
        // Defer loading Arabic dictionary to idle time so it doesn't block the critical rendering path
        if ('requestIdleCallback' in window) {
            window.requestIdleCallback(() => {
                window.I18n.loadDictionary('ar').then(notifyReady).catch(notifyReady);
            }, { timeout: 2500 });
        } else {
            setTimeout(() => {
                window.I18n.loadDictionary('ar').then(notifyReady).catch(notifyReady);
            }, 300);
        }
    }
});


/**
 * ProductI18n - shared localization helpers for demo catalogue data.
 * Product names/descriptions of the demo catalogue and the category labels are translated here,
 * so cards on the home page, shop, wishlist and cart match the language selected by the visitor.
 * Products added by the store owner (not in the table) keep their original text.
 */
window.ProductI18n = (function () {
    const translations = {
        1: {
            fr: {
                name: "Chemise homme décontractée en lin haut de gamme",
                description: "Chemise d'été élégante pour homme, confectionnée en lin 100% naturel de haute qualité. Coupe confortable idéale pour le travail, les sorties et les occasions spéciales, avec une excellente aération et des boutons résistants."
            },
            en: {
                name: "Men's Casual Premium Linen Shirt",
                description: "Elegant summer men's shirt made of 100% natural high-quality linen. Comfortable fit suitable for everyday wear, work, and events, featuring excellent breathability and durable buttons."
            }
        },
        2: {
            fr: {
                name: "Robe d'été élégante au design moderne et fluide",
                description: "Robe midi pour femme avec de délicats motifs floraux et un tissu en mousseline doux et léger. Dotée d'une ceinture élégante et d'une coupe attrayante offrant un confort absolu pour toutes vos occasions."
            },
            en: {
                name: "Elegant Summer Floral Midi Dress",
                description: "Women's midi dress with delicate floral prints in soft, lightweight chiffon fabric. Features an elegant waist belt and flattering cut for absolute comfort and a radiant look on any occasion."
            }
        },
        3: {
            fr: {
                name: "Chaussures de sport confortables pour la course et la marche",
                description: "Sneakers légères dotées de la technologie d'amorti à coussin d'air et d'un tissu en maille respirant, spécialement conçues pour un confort quotidien optimal et de longues séances de marche."
            },
            en: {
                name: "Comfortable Running & Walking Sneakers",
                description: "Lightweight sneakers featuring shock-absorbing air cushion technology and breathable mesh fabric, designed for daily comfort and long athletic sessions."
            }
        },
        4: {
            fr: {
                name: "Montre pour homme classique avec bracelet en cuir véritable",
                description: "Montre chronographe mécanique de luxe avec boîtier en acier inoxydable poli, cadran bleu marine royal, bracelet en cuir véritable, verre saphir inrayable et étanchéité."
            },
            en: {
                name: "Men's Classic Chronograph Leather Watch",
                description: "Luxury mechanical chronograph watch with polished stainless steel case, royal navy blue dial, genuine leather strap, scratch-resistant sapphire crystal, and water resistance."
            }
        },
        5: {
            fr: {
                name: "Parfum de luxe aux notes d'Oud et d'Ambre 100ml",
                description: "Parfum oriental d'exception en concentration Eau de Parfum longue tenue (+24h). Une formule unique associant bois d'oud noble, ambre royal et touches délicates de vanille veloutée."
            },
            en: {
                name: "Luxury Oud & Amber Royal Perfume 100ml",
                description: "Premium oriental Eau de Parfum with lasting power over 24 hours. A unique blend of aged oud wood, royal amber, and soft velvety vanilla accents."
            }
        },
        6: {
            fr: {
                name: "Batterie de cuisine en granit antiadhésif (4 pièces)",
                description: "Ensemble d'ustensiles de cuisine turcs haut de gamme avec revêtement en granit sain antiadhésif et inrayable (sans PFOA), poignées isolantes et couvercles en verre à vapeur."
            },
            en: {
                name: "Non-Stick Granite Cookware Set (4 Pieces)",
                description: "Premium Turkish granite cookware set with scratch-resistant, PFOA-free non-stick coating, heat-insulated handles, and tempered steam-vented glass lids."
            }
        },
        100: {
            fr: {
                name: "Ordinateur portable haute performance pour professionnels et développeurs",
                description: "Ordinateur portable ultra-rapide avec processeur puissant, écran antireflet haute définition, autonomie longue durée et châssis fin et élégant, idéal pour le travail et la programmation."
            },
            en: {
                name: "High-Performance Business & Coding Laptop",
                description: "Ultra-fast laptop featuring a powerful processor, anti-glare high-resolution display, extended battery life, and sleek lightweight chassis perfect for office work, coding, and study."
            }
        },
        101: {
            fr: {
                name: "Appareil photo numérique professionnel 4K pour photographie",
                description: "Appareil photo numérique professionnel avec capteur avancé et objectif haute résolution, enregistrement vidéo 4K, autofocus ultra-rapide et écran orientable pour la création de contenu."
            },
            en: {
                name: "Professional 4K Digital Camera for Photography",
                description: "Professional digital camera equipped with advanced sensor, high-resolution lens, 4K video recording, ultra-fast autofocus, and articulating screen for superior content creation."
            }
        }
    };

    const CATEGORY_ALIASES = {
        fashion: ['أزياء وملابس', 'ازياء وملابس', 'ملابس', 'أزياء', 'ازياء', 'ملابس وأحذية', 'fashion', 'mode'],
        watches: ['ساعات وإكسسوارات', 'ساعات واكسسوارات', 'ساعات', 'إكسسوارات', 'اكسسوارات', 'watches', 'montres'],
        beauty: ['عطور ومستحضرات تجميل', 'عطور وتجميل', 'عطور', 'تجميل', 'perfumes', 'beauty', 'parfums'],
        home: ['منزل وديكور', 'منزل', 'ديكور', 'أدوات منزلية', 'ادوات منزلية', 'مطبخ', 'home', 'maison'],
        electronics: ['هواتف وإلكترونيات', 'هواتف والكترونيات', 'إلكترونيات', 'الكترونيات', 'هواتف', 'electronics', 'electronique']
    };

    const norm = (s) => String(s || '').trim().toLowerCase()
        .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ');

    const aliasIndex = {};
    Object.keys(CATEGORY_ALIASES).forEach((key) => {
        CATEGORY_ALIASES[key].forEach((alias) => { aliasIndex[norm(alias)] = key; });
    });

    function currentLang(lang) {
        return lang || (window.I18n ? window.I18n.currentLang : 'ar');
    }

    function localize(prod, lang) {
        if (!prod) return { name: '', description: '' };
        const l = currentLang(lang);
        if (l === 'ar') return { name: prod.name || '', description: prod.description || '' };
        const trans = translations[Number(prod.id)] && translations[Number(prod.id)][l];
        return {
            name: (trans && trans.name) ? trans.name : (prod.name || ''),
            description: (trans && trans.description) ? trans.description : (prod.description || '')
        };
    }

    // Fallback labels so cards rendered before the locale file finishes loading are still translated
    const CATEGORY_FALLBACK = {
        fashion: { fr: 'Mode & Vêtements', en: 'Fashion & Clothing' },
        watches: { fr: 'Montres & Accessoires', en: 'Watches & Accessories' },
        beauty: { fr: 'Parfums & Beauté', en: 'Perfumes & Beauty' },
        home: { fr: 'Maison & Décoration', en: 'Home & Kitchen' },
        electronics: { fr: 'Électronique', en: 'Electronics' }
    };

    function category(rawName, lang) {
        const raw = rawName || '';
        const l = currentLang(lang);
        if (!raw || l === 'ar') return raw;
        const key = aliasIndex[norm(raw)];
        if (!key) return raw;
        if (window.I18n && typeof window.I18n.t === 'function') {
            const label = window.I18n.t('categories.' + key);
            if (label && label !== 'categories.' + key) return label;
        }
        return (CATEGORY_FALLBACK[key] && CATEGORY_FALLBACK[key][l]) || raw;
    }

    return { translations, localize, category };
})();
