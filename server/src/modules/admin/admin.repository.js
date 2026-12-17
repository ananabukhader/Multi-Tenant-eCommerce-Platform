import { queryForTenant } from '../../core/db.js';
// Data-access layer for the admin module. All SQL lives here.
// Course tables are unqualified; our tables live in souqly_app.

/** LIKE pattern matching `q` anywhere, with the user's % _ \ treated literally. */
const contains = (q) => `%${q.replace(/[\\%_]/g, '\\$&')}%`;

/**
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<any> }} deps
 */
export function createAdminRepository({ query }) {
  return {
    // ---- stores ----

    /** Stores with tenant and status (a store without a store_settings row is active). Keyset on id, ascending. */
    async listStores({ q, status, limit, afterId }) {
      const where = [];
      const params = [];
      if (status) { where.push("COALESCE(ss.status, 'active') = ?"); params.push(status); }
      if (q) {
        where.push('(s.name LIKE ? OR s.slug LIKE ? OR t.name LIKE ?)');
        params.push(contains(q), contains(q), contains(q));
      }
      if (afterId) { where.push('s.id > ?'); params.push(afterId); }
      params.push(limit + 1); // one extra row tells us whether there is a next page
      return query(
        `SELECT s.id, s.name, s.slug, COALESCE(ss.status, 'active') AS status, s.created_at AS createdAt,
                t.id AS tenantId, t.name AS tenantName, t.plan AS tenantPlan
           FROM stores s
           JOIN tenants t ON t.id = s.tenant_id
           LEFT JOIN souqly_app.store_settings ss ON ss.store_id = s.id
          ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
          ORDER BY s.id
          LIMIT ?`,
        params,
      );
    },

    async storeExists(storeId) {
      const rows = await query('SELECT id FROM stores WHERE id = ?', [storeId]);
      return rows.length > 0;
    },

    async upsertStoreStatus(storeId, status) {
      await query(
        `INSERT INTO souqly_app.store_settings (store_id, status) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status)`,
        [storeId, status],
      );
    },

    // ---- accounts ----

    /** Platform accounts, newest first. Keyset on id, descending. */
    async listAccounts({ role, q, active, limit, beforeId }) {
      const where = [];
      const params = [];
      if (role) { where.push('role = ?'); params.push(role); }
      if (active !== undefined) { where.push('is_active = ?'); params.push(active ? 1 : 0); }
      if (q) {
        where.push('(email LIKE ? OR first_name LIKE ? OR last_name LIKE ?)');
        params.push(contains(q), contains(q), contains(q));
      }
      if (beforeId) { where.push('id < ?'); params.push(beforeId); }
      params.push(limit + 1);
      return query(
        `SELECT id, first_name AS firstName, last_name AS lastName, email, role, tenant_id AS tenantId,
                is_active AS active, created_at AS createdAt
           FROM souqly_app.accounts
          ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
          ORDER BY id DESC
          LIMIT ?`,
        params,
      );
    },

    async findAccount(accountId) {
      const rows = await query('SELECT id, is_active AS active FROM souqly_app.accounts WHERE id = ?', [accountId]);
      return rows[0] || null;
    },

    async setAccountActive(accountId, active) {
      await query('UPDATE souqly_app.accounts SET is_active = ? WHERE id = ?', [active ? 1 : 0, accountId]);
    },

    // ---- stats ----

    storeCountsByStatus: () => query(
      `SELECT COALESCE(ss.status, 'active') AS status, COUNT(*) AS n
         FROM stores s LEFT JOIN souqly_app.store_settings ss ON ss.store_id = s.id
        GROUP BY COALESCE(ss.status, 'active')`,
    ),

    async countOrdersTodayAcrossShards() {
      const [bounds] = await query(`
        SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS fromDate,
               DATE_FORMAT(CURDATE() + INTERVAL 1 DAY, '%Y-%m-%d') AS toDate
      `);
      const mappings = await query(`
        SELECT tenant_id, shard_id FROM souqly_app.tenant_shards
        WHERE shard_id <> 0 ORDER BY shard_id, tenant_id
      `);
      const moved = mappings.map(row => row.tenant_id);
      const byShard = new Map();
      for (const row of mappings) {
        if (!byShard.has(row.shard_id)) byShard.set(row.shard_id, []);
        byShard.get(row.shard_id).push(row.tenant_id);
      }

      const countSql = 'SELECT COUNT(*) AS n FROM orders WHERE created_at >= ? AND created_at < ?';
      const dates = [bounds.fromDate, bounds.toDate];
      const primary = moved.length
        ? query(`${countSql} AND tenant_id NOT IN (?)`, [...dates, moved])
        : query(countSql, dates);
      const remote = [...byShard.values()].map(ids => queryForTenant(
        ids[0], `${countSql} AND tenant_id IN (?)`, [...dates, ids],
      ));
      const counts = await Promise.all([primary, ...remote]);
      return counts.reduce((total, [row]) => total + Number(row.n), 0);
    },

    tenantCountsByPlan: () => query('SELECT plan, COUNT(*) AS n FROM tenants GROUP BY plan'),

    accountCountsByRole: () => query('SELECT role, COUNT(*) AS n FROM souqly_app.accounts GROUP BY role'),

    async maxOrderId() {
      const rows = await query('SELECT MAX(id) AS id FROM orders');
      return rows[0].id === null ? null : Number(rows[0].id);
    },

    /** First order with id >= fromId and whether it was created today. orders.created_at has no index: look up by PK only. */
    async probeOrder(fromId) {
      const rows = await query(
        'SELECT id, created_at >= CURDATE() AS today FROM orders WHERE id >= ? ORDER BY id LIMIT 1',
        [fromId],
      );
      return rows[0] ? { id: Number(rows[0].id), today: Boolean(rows[0].today) } : null;
    },

    async countOrdersFromId(fromId) {
      const rows = await query('SELECT COUNT(*) AS n FROM orders WHERE id >= ?', [fromId]);
      return Number(rows[0].n);
    },
  };
}
