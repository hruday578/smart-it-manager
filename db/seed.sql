-- =====================================================================
-- seed.sql : sample (fictional) data
-- Run AFTER schema.sql:
--   psql -U postgres -h localhost -p 5433 -d it_asset_manager -f db/seed.sql
-- Dates are relative to today (IST), so the dashboard always has data
-- for "renewing in 30 days" and "warranty expiring in 30 days".
-- Safe to run again: it clears the tables first.
-- =====================================================================

SET timezone = 'Asia/Kolkata';   -- makes CURRENT_DATE the IST date

TRUNCATE assets, subscriptions, employees RESTART IDENTITY CASCADE;

-- ---------------------------------------------------------------------
-- 6 employees (1 inactive, to test the "only active can get assets" rule)
-- ---------------------------------------------------------------------
INSERT INTO employees (employee_id, employee_name, email, department, employment_status) VALUES
('EMP001', 'Aarav Sharma',  'aarav.sharma@example.com',  'Engineering', 'Active'),
('EMP002', 'Priya Nair',    'priya.nair@example.com',    'Design',      'Active'),
('EMP003', 'Rohan Mehta',   'rohan.mehta@example.com',   'Finance',     'Active'),
('EMP004', 'Sneha Iyer',    'sneha.iyer@example.com',    'HR',          'Active'),
('EMP005', 'Karthik Reddy', 'karthik.reddy@example.com', 'Engineering', 'Active'),
('EMP006', 'Ananya Das',    'ananya.das@example.com',    'Marketing',   'Inactive');

-- ---------------------------------------------------------------------
-- 10 assets
--  * every category except one repeats; all 4 statuses are present
--  * AST-003 and AST-007 have warranty expiring within 30 days
-- ---------------------------------------------------------------------
INSERT INTO assets
 (asset_code, asset_name, asset_category, brand, model, serial_number,
  purchase_date, purchase_price, warranty_expiry_date, asset_status,
  assigned_employee_id, notes)
VALUES
('AST-001', 'MacBook Pro 14"', 'Laptop', 'Apple', 'MacBook Pro 14 M3', 'SN-APL-100231',
  CURRENT_DATE - 400, 189900.00, CURRENT_DATE + 330, 'Assigned',
  (SELECT id FROM employees WHERE employee_id = 'EMP001'), 'Developer laptop'),

('AST-002', 'Dell Latitude 5440', 'Laptop', 'Dell', 'Latitude 5440', 'SN-DEL-554012',
  CURRENT_DATE - 300, 82500.00, CURRENT_DATE + 430, 'Assigned',
  (SELECT id FROM employees WHERE employee_id = 'EMP002'), NULL),

('AST-003', 'Lenovo ThinkPad E14', 'Laptop', 'Lenovo', 'ThinkPad E14 Gen 4', 'SN-LEN-778201',
  CURRENT_DATE - 700, 68000.00, CURRENT_DATE + 12, 'Assigned',
  (SELECT id FROM employees WHERE employee_id = 'EMP003'), 'Warranty ending soon'),

('AST-004', 'HP ProDesk 400', 'Desktop', 'HP', 'ProDesk 400 G9', 'SN-HP-330918',
  CURRENT_DATE - 500, 54000.00, CURRENT_DATE + 230, 'Available',
  NULL, 'Spare desktop for new joiners'),

('AST-005', 'iPhone 15', 'Mobile Phone', 'Apple', 'iPhone 15 128GB', 'SN-APL-882104',
  CURRENT_DATE - 250, 79900.00, CURRENT_DATE + 115, 'Assigned',
  (SELECT id FROM employees WHERE employee_id = 'EMP004'), NULL),

('AST-006', 'Dell UltraSharp 27"', 'Monitor', 'Dell', 'U2723QE', 'SN-DEL-901233',
  CURRENT_DATE - 600, 31500.00, CURRENT_DATE + 130, 'Assigned',
  (SELECT id FROM employees WHERE employee_id = 'EMP005'), '4K monitor'),

('AST-007', 'Cisco Catalyst 1000 Switch', 'Networking Equipment', 'Cisco', 'Catalyst C1000-24T', 'SN-CSC-445120',
  CURRENT_DATE - 1000, 45000.00, CURRENT_DATE + 25, 'Available',
  NULL, 'Server room switch, warranty ending soon'),

('AST-008', 'Logitech MX Keys Combo', 'Accessories', 'Logitech', 'MX Keys Combo', 'SN-LOG-120987',
  CURRENT_DATE - 200, 12500.00, CURRENT_DATE + 165, 'Available',
  NULL, 'Keyboard and mouse set'),

('AST-009', 'Samsung Galaxy S22', 'Mobile Phone', 'Samsung', 'Galaxy S22', 'SN-SAM-660045',
  CURRENT_DATE - 1300, 59900.00, CURRENT_DATE - 100, 'Under Maintenance',
  NULL, 'Screen replacement in progress'),

('AST-010', 'Epson L3250 Printer', 'Other', 'Epson', 'EcoTank L3250', 'SN-EPS-209871',
  CURRENT_DATE - 1500, 21000.00, CURRENT_DATE - 400, 'Retired',
  NULL, 'Retired, kept for records');

-- ---------------------------------------------------------------------
-- 9 subscriptions
--  * all 4 billing cycles, Active / Cancelled / Expired statuses
--  * several renew within 30 days
--  * several have utilization below 50%
-- ---------------------------------------------------------------------
INSERT INTO subscriptions
 (subscription_name, service_provider, subscription_category, subscription_cost,
  billing_cycle, subscription_start_date, next_renewal_date,
  total_licenses, used_licenses, subscription_status, auto_renewal, notes)
VALUES
('Google Workspace', 'Google', 'Productivity Software', 10000.00,
  'Monthly', CURRENT_DATE - 300, CURRENT_DATE + 9, 50, 46, 'Active', TRUE,
  'Email, Drive and Meet'),

('GitHub Team', 'GitHub', 'Developer Tools', 24000.00,
  'Yearly', CURRENT_DATE - 344, CURRENT_DATE + 21, 20, 8, 'Active', TRUE,
  'Low utilization (40%)'),

('AWS Hosting', 'Amazon Web Services', 'Cloud Infrastructure', 30000.00,
  'Quarterly', CURRENT_DATE - 200, CURRENT_DATE + 48, 1, 1, 'Active', TRUE,
  'Production hosting account'),

('OpenAI API', 'OpenAI', 'Artificial Intelligence', 15000.00,
  'Monthly', CURRENT_DATE - 150, CURRENT_DATE + 5, 10, 4, 'Active', FALSE,
  'Low utilization (40%)'),

('Zoho CRM', 'Zoho', 'Other', 45000.00,
  'Half-Yearly', CURRENT_DATE - 100, CURRENT_DATE + 80, 25, 11, 'Active', TRUE,
  'Low utilization (44%)'),

('Slack Business+', 'Slack', 'Communication', 21000.00,
  'Quarterly', CURRENT_DATE - 240, CURRENT_DATE + 60, 40, 36, 'Active', TRUE,
  NULL),

('GoDaddy Domains', 'GoDaddy', 'Domain and Hosting', 3500.00,
  'Yearly', CURRENT_DATE - 350, CURRENT_DATE + 15, 5, 5, 'Active', TRUE,
  'Company domain registrations'),

('Trello Premium', 'Atlassian', 'Other', 12000.00,
  'Yearly', CURRENT_DATE - 500, CURRENT_DATE - 135, 15, 3, 'Cancelled', FALSE,
  'Cancelled, excluded from expenses'),

('Kaspersky Endpoint Security', 'Kaspersky', 'Security', 18000.00,
  'Yearly', CURRENT_DATE - 400, CURRENT_DATE - 35, 30, 22, 'Expired', FALSE,
  'Expired, excluded from expenses');
