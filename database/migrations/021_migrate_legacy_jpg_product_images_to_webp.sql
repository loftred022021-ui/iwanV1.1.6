-- Migration 021: Migrate remaining legacy product image URLs and variants from JPG to WebP
UPDATE products
   SET image_url = '/images/prod_linen_shirt.webp',
       images = JSON_ARRAY('/images/prod_linen_shirt.webp', '/images/prod_linen_shirt_white.webp', '/images/prod_linen_shirt_navy.webp', '/images/prod_linen_shirt_detail.webp')
 WHERE id = 1;

UPDATE products
   SET image_url = '/images/prod_summer_dress.webp',
       images = JSON_ARRAY('/images/prod_summer_dress.webp', '/images/prod_summer_dress_coral.webp', '/images/prod_summer_dress_detail.webp')
 WHERE id = 2;

UPDATE products
   SET image_url = '/images/prod_classic_watch.webp',
       images = JSON_ARRAY('/images/prod_classic_watch.webp', '/images/prod_classic_watch_detail.webp')
 WHERE id = 4;

UPDATE products
   SET image_url = '/images/prod_cookware.webp',
       images = JSON_ARRAY('/images/prod_cookware.webp', '/images/prod_cookware_pan.webp')
 WHERE id = 6;

-- Product variants updates
UPDATE product_variants SET image_url = '/images/prod_linen_shirt.webp'       WHERE sku = 'SHIRT-BEIGE-M';
UPDATE product_variants SET image_url = '/images/prod_linen_shirt.webp'       WHERE sku = 'SHIRT-BEIGE-L';
UPDATE product_variants SET image_url = '/images/prod_linen_shirt.webp'       WHERE sku = 'SHIRT-BEIGE-XL';
UPDATE product_variants SET image_url = '/images/prod_linen_shirt_white.webp' WHERE sku = 'SHIRT-WHITE-L';
UPDATE product_variants SET image_url = '/images/prod_linen_shirt_navy.webp'  WHERE sku = 'SHIRT-NAVY-L';

UPDATE product_variants SET image_url = '/images/prod_summer_dress.webp'       WHERE sku = 'DRESS-S';
UPDATE product_variants SET image_url = '/images/prod_summer_dress.webp'       WHERE sku = 'DRESS-M';
UPDATE product_variants SET image_url = '/images/prod_summer_dress_coral.webp' WHERE sku = 'DRESS-CORAL-M';

-- Catch-all for any other local product image references
UPDATE products SET image_url = REPLACE(image_url, '.jpg', '.webp') WHERE image_url LIKE '/images/prod_%.jpg';
UPDATE product_variants SET image_url = REPLACE(image_url, '.jpg', '.webp') WHERE image_url LIKE '/images/prod_%.jpg';
