-- Account status used by the admin "disable user" action ('active' | 'disabled').
ALTER TABLE users ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'active';
