// All SQL of the auth module. Our tables: souqly_app.* — course tables: unqualified (MYSQL_DATABASE).
import { query } from '../../core/db.js';

export async function findAccountByEmail(email) {
  const rows = await query(
    `SELECT id, email, password_hash AS passwordHash, role, first_name AS firstName, last_name AS lastName,
            tenant_id AS tenantId, is_active AS isActive
       FROM souqly_app.accounts WHERE email = ? LIMIT 1`,
    [email],
  );
  return rows[0] || null;
}

export async function insertCustomerAccount({ email, passwordHash, firstName, lastName, phone, countryCode }) {
  const r = await query(
    `INSERT INTO souqly_app.accounts (email, password_hash, role, first_name, last_name, phone, country_code)
     VALUES (?, ?, 'customer', ?, ?, ?, ?)`,
    [email, passwordHash, firstName, lastName, phone ?? null, countryCode],
  );
  return r.insertId;
}

/** All stores of a tenant with their status (missing settings row = active). */
export async function storesOfTenant(tenantId) {
  return query(
    `SELECT s.id, s.name, s.slug, s.currency, COALESCE(ss.status, 'active') AS status
       FROM stores s
       LEFT JOIN souqly_app.store_settings ss ON ss.store_id = s.id
      WHERE s.tenant_id = ?
      ORDER BY s.id`,
    [tenantId],
  );
}
