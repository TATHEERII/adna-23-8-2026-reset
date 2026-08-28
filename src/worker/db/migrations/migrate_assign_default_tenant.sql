INSERT INTO tenants (id, name, join_code, status, created_by, approved_by, approved_at, created_at, updated_at)
VALUES (
  'default-tenant-001',
  'Import Business',
  'IMPORTBIZ',
  'active',
  (SELECT id FROM users WHERE username = 'admin' LIMIT 1),
  (SELECT id FROM users WHERE username = 'admin' LIMIT 1),
  datetime('now'),
  datetime('now'),
  datetime('now')
);

UPDATE users SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL AND username != 'admin';

UPDATE users SET role = 'super_admin', tenant_id = NULL WHERE username = 'admin';

UPDATE registers SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
UPDATE purchases SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
UPDATE sales SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
UPDATE expenses SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
UPDATE payments SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
UPDATE notifications SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
UPDATE audit_logs SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
UPDATE sync_queue SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
UPDATE sync_conflicts SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
UPDATE settings SET tenant_id = 'default-tenant-001' WHERE tenant_id IS NULL;
