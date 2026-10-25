-- Migration 022: Add high-performance laptop demo product (id 100) and its variants if not present
INSERT INTO categories (name, slug)
SELECT 'هواتف وإلكترونيات', 'electronics'
WHERE NOT EXISTS (
    SELECT 1 FROM categories WHERE name = 'هواتف وإلكترونيات' OR slug = 'electronics' OR slug = 'phones-electronics'
);

INSERT INTO products (id, category_id, name, price, old_price, stock, image_url, images, status, description, rating)
SELECT 
    100,
    c.id,
    'حاسوب محمول فائق الأداء للأعمال والبرمجة',
    3900.00,
    5200.00,
    16,
    '/images/prod_laptop.webp',
    JSON_ARRAY('/images/prod_laptop.webp', '/images/prod_laptop_screen.webp', '/images/prod_laptop_side.webp'),
    'active',
    'حاسوب محمول فائق السرعة بمعالج قوي وشاشة عالية الدقة مضادة للانعكاس، بطارية تدوم طويلاً وهيكل أنيق خفيف الوزن مثالي للعمل المكتبي والبرمجة والدراسة.',
    4.50
FROM categories c
WHERE c.name = 'هواتف وإلكترونيات' OR c.slug = 'electronics' OR c.slug = 'phones-electronics'
LIMIT 1
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    price = VALUES(price),
    old_price = VALUES(old_price),
    stock = VALUES(stock),
    image_url = VALUES(image_url),
    images = VALUES(images),
    status = 'active',
    description = VALUES(description);

INSERT INTO product_variants (product_id, sku, name, price_modifier, stock, image_url)
VALUES 
    (100, 'LAP-16-512', '16GB RAM / 512GB SSD', 0.00, 10, '/images/prod_laptop.webp'),
    (100, 'LAP-32-1TB', '32GB RAM / 1TB SSD', 1200.00, 6, '/images/prod_laptop_screen.webp')
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    price_modifier = VALUES(price_modifier),
    image_url = VALUES(image_url),
    stock = VALUES(stock);
