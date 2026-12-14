-- =====================================================================
-- schema.sql : Smart IT Asset & Subscription Management System
-- Database: PostgreSQL
-- Run with:
--   psql -U postgres -h localhost -p 5433 -d it_asset_manager -f db/schema.sql
-- WARNING: this drops and recreates the tables (all data is lost).
-- =====================================================================

DROP TABLE IF EXISTS assets;
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS employees;

-- ---------------------------------------------------------------------
-- employees
-- ---------------------------------------------------------------------
CREATE TABLE employees (
    id                SERIAL PRIMARY KEY,
    employee_id       VARCHAR(30)  NOT NULL UNIQUE,          -- business ID, e.g. EMP001
    employee_name     VARCHAR(100) NOT NULL,
    email             VARCHAR(150) NOT NULL UNIQUE,
    department        VARCHAR(80)  NOT NULL,
    employment_status VARCHAR(10)  NOT NULL DEFAULT 'Active',
    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_employee_status
        CHECK (employment_status IN ('Active', 'Inactive'))
);

CREATE INDEX idx_employees_department ON employees (department);
CREATE INDEX idx_employees_status     ON employees (employment_status);

-- ---------------------------------------------------------------------
-- assets
-- ---------------------------------------------------------------------
CREATE TABLE assets (
    id                   SERIAL PRIMARY KEY,
    asset_code           VARCHAR(30)    NOT NULL UNIQUE,     -- business ID, e.g. AST-001
    asset_name           VARCHAR(150)   NOT NULL,
    asset_category       VARCHAR(30)    NOT NULL,
    brand                VARCHAR(80)    NOT NULL,
    model                VARCHAR(100)   NOT NULL,
    serial_number        VARCHAR(100)   NOT NULL,
    purchase_date        DATE           NOT NULL,
    purchase_price       NUMERIC(12, 2) NOT NULL,            -- money = NUMERIC, never float
    warranty_expiry_date DATE           NOT NULL,
    asset_status         VARCHAR(20)    NOT NULL DEFAULT 'Available',
    assigned_employee_id INTEGER        NULL
        REFERENCES employees (id) ON DELETE RESTRICT,
    notes                TEXT           NULL,
    created_at           TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_asset_category CHECK (asset_category IN (
        'Laptop', 'Desktop', 'Mobile Phone', 'Monitor',
        'Networking Equipment', 'Accessories', 'Other')),
    CONSTRAINT chk_asset_status CHECK (asset_status IN (
        'Available', 'Assigned', 'Under Maintenance', 'Retired')),
    CONSTRAINT chk_asset_price    CHECK (purchase_price > 0),
    CONSTRAINT chk_asset_warranty CHECK (warranty_expiry_date >= purchase_date),
    -- An asset is 'Assigned' if and only if it has an employee.
    CONSTRAINT chk_asset_assignment CHECK (
        (asset_status = 'Assigned' AND assigned_employee_id IS NOT NULL)
        OR
        (asset_status <> 'Assigned' AND assigned_employee_id IS NULL)
    )
);

CREATE INDEX idx_assets_category ON assets (asset_category);
CREATE INDEX idx_assets_status   ON assets (asset_status);
CREATE INDEX idx_assets_employee ON assets (assigned_employee_id);
CREATE INDEX idx_assets_serial   ON assets (serial_number);
CREATE INDEX idx_assets_warranty ON assets (warranty_expiry_date);

-- ---------------------------------------------------------------------
-- subscriptions
-- ---------------------------------------------------------------------
CREATE TABLE subscriptions (
    id                      SERIAL PRIMARY KEY,
    subscription_name       VARCHAR(150)   NOT NULL,
    service_provider        VARCHAR(100)   NOT NULL,
    subscription_category   VARCHAR(30)    NOT NULL,
    subscription_cost       NUMERIC(12, 2) NOT NULL,         -- cost per billing cycle, in INR
    billing_cycle           VARCHAR(15)    NOT NULL,
    subscription_start_date DATE           NOT NULL,
    next_renewal_date       DATE           NOT NULL,
    total_licenses          INTEGER        NOT NULL,
    used_licenses           INTEGER        NOT NULL DEFAULT 0,
    subscription_status     VARCHAR(15)    NOT NULL DEFAULT 'Active',
    auto_renewal            BOOLEAN        NOT NULL DEFAULT TRUE,
    notes                   TEXT           NULL,
    created_at              TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_sub_category CHECK (subscription_category IN (
        'Productivity Software', 'Cloud Infrastructure', 'Artificial Intelligence',
        'Developer Tools', 'Security', 'Domain and Hosting', 'Communication', 'Other')),
    CONSTRAINT chk_sub_cycle  CHECK (billing_cycle IN (
        'Monthly', 'Quarterly', 'Half-Yearly', 'Yearly')),
    CONSTRAINT chk_sub_status CHECK (subscription_status IN (
        'Active', 'Expired', 'Cancelled')),
    CONSTRAINT chk_sub_cost       CHECK (subscription_cost > 0),
    CONSTRAINT chk_sub_licenses   CHECK (total_licenses > 0),
    CONSTRAINT chk_sub_used       CHECK (used_licenses >= 0 AND used_licenses <= total_licenses),
    CONSTRAINT chk_sub_renewal    CHECK (next_renewal_date >= subscription_start_date)
);

CREATE INDEX idx_subs_status   ON subscriptions (subscription_status);
CREATE INDEX idx_subs_cycle    ON subscriptions (billing_cycle);
CREATE INDEX idx_subs_category ON subscriptions (subscription_category);
CREATE INDEX idx_subs_renewal  ON subscriptions (next_renewal_date);
