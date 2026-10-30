-- Migration 016: Update store settings branding and contact email
-- Ensures that any legacy myshop references or old contact email values in store_settings are updated to Iwan.

UPDATE store_settings 
SET setting_value = 'contact@example.com' 
WHERE setting_key = 'store_email' 
  AND (setting_value LIKE '%myshop%' OR setting_value = 'contact@example.com');

UPDATE store_settings 
SET setting_value = 'متجر إيوان' 
WHERE setting_key = 'store_name' 
  AND (setting_value LIKE '%myshop%' OR setting_value LIKE '%My Shop%' OR setting_value = 'متجر ماي شوب');

UPDATE store_settings 
SET setting_value = REPLACE(setting_value, 'myshop.dz', 'example.com') 
WHERE setting_value LIKE '%myshop.dz%';

UPDATE store_settings 
SET setting_value = REPLACE(setting_value, 'myshop', 'iwan') 
WHERE setting_value LIKE '%myshop%';
