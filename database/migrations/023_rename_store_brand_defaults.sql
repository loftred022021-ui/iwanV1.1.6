-- Migration 023: Rename the default store brand (Rewaq -> Iwan)
-- Updates only values that still hold the previous defaults, so any name or e-mail
-- already customised from the admin panel is preserved. Safe to run more than once.

UPDATE store_settings
SET setting_value = 'متجر إيوان'
WHERE setting_key = 'store_name'
  AND setting_value = 'متجر رواق';

UPDATE store_settings
SET setting_value = 'contact@example.com'
WHERE setting_key = 'store_email'
  AND setting_value IN ('contact@rewaq.dz', 'contact@rewaq-store.dz');
