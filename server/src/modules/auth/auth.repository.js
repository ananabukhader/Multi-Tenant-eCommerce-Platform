// Data-access layer for accounts and stores of a tenant. All SQL of the auth module lives here.
// Our tables: souqly_app.* — course tables: unqualified (MYSQL_DATABASE).

/**
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<any> }} deps
 */
export function createAuthRepository({ query, queryTenant = (_tenantId, sql, params) => query(sql, params) }) {
  return {
    async findAccountByEmail(email) {
      const rows = await query(
        `SELECT id, email, password_hash AS passwordHash, role, first_name AS firstName, last_name AS lastName,
                tenant_id AS tenantId, is_active AS isActive
           FROM souqly_app.accounts WHERE email = ? LIMIT 1`,
        [email],
      );
      return rows[0] || null;
    },

    async insertCustomerAccount({ email, passwordHash, firstName, lastName, phone, countryCode }) {
      const r = await query(
        `INSERT INTO souqly_app.accounts (email, password_hash, role, first_name, last_name, phone, country_code)
         VALUES (?, ?, 'customer', ?, ?, ?, ?)`,
        [email, passwordHash, firstName, lastName, phone ?? null, countryCode],
      );
      return r.insertId;
    },

    /** All stores of a tenant with their status (missing settings row = active). */
    async storesOfTenant(tenantId) {
      return queryTenant(
        tenantId,
        `SELECT s.id, s.name, s.slug, s.currency, COALESCE(ss.status, 'active') AS status
           FROM stores s
           LEFT JOIN souqly_app.store_settings ss ON ss.store_id = s.id
          WHERE s.tenant_id = ?
          ORDER BY s.id`,
        [tenantId],
      );
    },
  };
}
