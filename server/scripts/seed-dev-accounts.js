// npm run seed:dev-accounts — creates known test logins in souqly_app (idempotent, safe to re-run).
//   admin@souqly.test                     → admin
//   merchant<tenantId>@souqly.test        → one merchant per tenant (180)
//   <real customer email>                 → 5 customers with the most course orders, linked to their
//                                           per-store `customers` rows so they see their order history
// Password for all: Souqly123!
import bcrypt from 'bcrypt';
import { pool, query } from '../src/core/db.js';

const PASSWORD = 'Souqly123!';
const CUSTOMERS_TO_SEED = 5;

async function upsertAccount(a) {
  await query(
    `INSERT INTO souqly_app.accounts (email, password_hash, role, first_name, last_name, phone, country_code, tenant_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = VALUES(role),
                             tenant_id = VALUES(tenant_id), is_active = 1`,
    [a.email, a.hash, a.role, a.firstName, a.lastName, a.phone ?? null, a.countryCode ?? 'PS', a.tenantId ?? null],
  );
  const [row] = await query('SELECT id FROM souqly_app.accounts WHERE email = ?', [a.email]);
  return row.id;
}

async function main() {
  const t0 = Date.now();
  const hash = await bcrypt.hash(PASSWORD, 12); // one hash reused → fast
  const out = [];

  // 1) admin
  await upsertAccount({ email: 'admin@souqly.test', hash, role: 'admin', firstName: 'Platform', lastName: 'Admin' });
  out.push({ role: 'admin', email: 'admin@souqly.test', note: '' });

  // 2) one merchant per tenant
  const tenants = await query(
    `SELECT t.id, t.name, t.plan, GROUP_CONCAT(s.id ORDER BY s.id) AS storeIds
       FROM tenants t JOIN stores s ON s.tenant_id = t.id
      GROUP BY t.id, t.name, t.plan ORDER BY t.id`,
  );
  for (const t of tenants) {
    await upsertAccount({
      email: `merchant${t.id}@souqly.test`, hash, role: 'merchant', tenantId: t.id,
      firstName: 'Merchant', lastName: String(t.name).slice(0, 60),
    });
  }
  // show the tenants that own the 5 biggest stores (by order count) + 2 small ones
  const big = await query(
    `SELECT s.id AS storeId, s.tenant_id AS tenantId, s.name, COUNT(*) AS orders
       FROM orders o JOIN stores s ON s.id = o.store_id
      GROUP BY s.id, s.tenant_id, s.name ORDER BY orders DESC`,
  );
  const shown = [...new Map([...big.slice(0, 5), ...big.slice(-2)].map((s) => [s.storeId, s])).values()];
  for (const s of shown) {
    out.push({ role: 'merchant', email: `merchant${s.tenantId}@souqly.test`, note: `store ${s.storeId} "${s.name}" — ${s.orders} orders` });
  }

  // 3) customers with the most orders → platform accounts linked to ALL their per-store customer rows
  const top = await query(
    `SELECT c.email, c.first_name, c.last_name, c.phone, c.country_code, COUNT(*) AS orders
       FROM orders o JOIN customers c ON c.id = o.customer_id
      WHERE o.customer_id IN (SELECT customer_id FROM (
              SELECT customer_id FROM orders GROUP BY customer_id ORDER BY COUNT(*) DESC LIMIT ?) x)
      GROUP BY c.email, c.first_name, c.last_name, c.phone, c.country_code
      ORDER BY orders DESC`,
    [CUSTOMERS_TO_SEED],
  );
  for (const c of top) {
    const accountId = await upsertAccount({
      email: c.email, hash, role: 'customer', firstName: c.first_name, lastName: c.last_name,
      phone: c.phone, countryCode: c.country_code,
    });
    const rows = await query('SELECT id, store_id FROM customers WHERE email = ?', [c.email]); // seed only: no email index
    for (const r of rows) {
      await query(
        'INSERT IGNORE INTO souqly_app.account_customers (account_id, store_id, customer_id) VALUES (?, ?, ?)',
        [accountId, r.store_id, r.id],
      );
    }
    out.push({ role: 'customer', email: c.email, note: `${c.orders} orders, ${rows.length} store(s)` });
  }

  console.log(`\nSeeded ${1 + tenants.length + top.length} accounts in ${((Date.now() - t0) / 1000).toFixed(1)}s — password for all: ${PASSWORD}\n`);
  console.table(out);
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => pool.end());
