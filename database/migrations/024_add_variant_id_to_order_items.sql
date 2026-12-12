-- Store the purchased variant on each order line so variant stock can be restored on cancel/delete.
ALTER TABLE order_items ADD COLUMN variant_id INT UNSIGNED NULL AFTER product_id;
