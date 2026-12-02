-- Run once against the existing ShopWeb PostgreSQL database before deploying app.py.
ALTER TABLE business ADD COLUMN IF NOT EXISTS settings JSON;
ALTER TABLE product ADD COLUMN IF NOT EXISTS category VARCHAR(100) NOT NULL DEFAULT 'General';
CREATE TABLE IF NOT EXISTS employee (
    id SERIAL PRIMARY KEY,
    business_id INTEGER NOT NULL REFERENCES business(id) ON DELETE CASCADE,
    name VARCHAR(160) NOT NULL,
    role VARCHAR(100) NOT NULL DEFAULT 'Staff',
    phone VARCHAR(40),
    start_date DATE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_employee_business_id ON employee (business_id);
