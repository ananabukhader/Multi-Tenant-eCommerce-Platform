import { query, queryForTenant } from '../../core/db.js';

// Store row + our extension fields. Scoped by tenant: another tenant's store returns no row.
export async function findStore(tenantId, storeId, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const rows = await q(
    `SELECT s.id, s.name, s.slug, s.currency,
            COALESCE(ss.status, 'active') AS status,
            ss.description, ss.logo_url, ss.contact_email, ss.contact_phone
       FROM stores s
       LEFT JOIN souqly_app.store_settings ss ON ss.store_id = s.id
      WHERE s.id = ? AND s.tenant_id = ?`,
    [storeId, tenantId],
  );
  return rows[0] || null;
}

export async function updateStoreName(tenantId, storeId, name, q = (sql, params) => queryForTenant(tenantId, sql, params)) {
  const res = await q(
    'UPDATE stores SET name = ? WHERE id = ? AND tenant_id = ?',
    [name, storeId, tenantId],
  );
  return res.affectedRows;
}

export async function upsertStoreSettings(storeId, s, q = query) {
  await q(
    `INSERT INTO souqly_app.store_settings
       (store_id, description, logo_url, contact_email, contact_phone)
     VALUES (?, ?, ?, ?, ?) AS new
     ON DUPLICATE KEY UPDATE
       description = new.description,
       logo_url = new.logo_url,
       contact_email = new.contact_email,
       contact_phone = new.contact_phone`,
    [storeId, s.description, s.logoUrl, s.contactEmail, s.contactPhone],
  );
}
