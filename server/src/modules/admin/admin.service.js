import { config } from '../../config.js';
// Business layer for platform administration. Depends only on the repository and event bus it is given.
import { badRequest, conflict, notFound } from '../../core/errors.js';
import { decodeCursor, page } from '../../core/pagination.js';

/** The id inside an opaque cursor, or null for the first page. */
function cursorId(cursor) {
  const c = decodeCursor(cursor);
  if (!c) return null;
  if (!Number.isInteger(c.id) || c.id < 1) throw badRequest('INVALID_CURSOR', 'Invalid cursor');
  return c.id;
}

/**
 * @param {{
 *   repo: ReturnType<typeof import('./admin.repository.js').createAdminRepository>,
 *   events: { emit: Function, EVENTS: Record<string, string> },
 * }} deps
 */
export function createAdminService({ repo, events }) {
  /**
   * Orders created today. orders.created_at is not indexed, but ids grow with time, so "created today" is
   * monotone in id: binary-search the smallest id whose first order at or after it is from today
   * (primary-key lookups only), then count the id range from there.
   */
  async function ordersToday() {
    if (config.shardingEnabled) return repo.countOrdersTodayAcrossShards();
    const maxId = await repo.maxOrderId();
    if (maxId === null) return 0;
    const last = await repo.probeOrder(maxId);
    if (!last || !last.today) return 0;
    let lo = 1;
    let hi = maxId;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const first = await repo.probeOrder(mid);
      if (first && first.today) hi = mid; else lo = mid + 1;
    }
    return repo.countOrdersFromId(lo);
  }

  return {
    // ---- stores ----

    async listStores({ q, status, limit, cursor }) {
      const rows = await repo.listStores({ q, status, limit, afterId: cursorId(cursor) });
      const { items, nextCursor } = page(rows, limit, (last) => ({ id: Number(last.id) }));
      return {
        nextCursor,
        items: items.map((s) => ({
          id: Number(s.id),
          name: s.name,
          slug: s.slug,
          status: s.status,
          tenant: { id: Number(s.tenantId), name: s.tenantName, plan: s.tenantPlan },
          createdAt: s.createdAt,
        })),
      };
    },

    async setStoreStatus(storeId, status) {
      if (!(await repo.storeExists(storeId))) throw notFound('Store');
      await repo.upsertStoreStatus(storeId, status);
      events.emit(events.EVENTS.STORE_STATUS_CHANGED, { storeId, status });
      return { id: storeId, status };
    },

    // ---- accounts ----

    async listAccounts({ role, q, active, limit, cursor }) {
      const rows = await repo.listAccounts({ role, q, active, limit, beforeId: cursorId(cursor) });
      const { items, nextCursor } = page(rows, limit, (last) => ({ id: Number(last.id) }));
      return {
        nextCursor,
        items: items.map((a) => ({
          id: Number(a.id),
          firstName: a.firstName,
          lastName: a.lastName,
          email: a.email,
          role: a.role,
          tenantId: a.tenantId === null ? null : Number(a.tenantId),
          active: Boolean(a.active),
          createdAt: a.createdAt,
        })),
      };
    },

    async setAccountActive(accountId, active, actingAdminId) {
      const account = await repo.findAccount(accountId);
      if (!account) throw notFound('Account');
      if (!active && accountId === actingAdminId) {
        throw conflict('CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account');
      }
      await repo.setAccountActive(accountId, active);
      // Emitted even if it was already inactive, so any session that survived is revoked.
      if (!active) events.emit(events.EVENTS.USER_DEACTIVATED, { userId: accountId });
      return { id: accountId, active };
    },

    // ---- stats ----

    async stats() {
      const [stores, plans, roles, today] = await Promise.all([
        repo.storeCountsByStatus(),
        repo.tenantCountsByPlan(),
        repo.accountCountsByRole(),
        ordersToday(),
      ]);
      const count = (rows, key, name) => Number(rows.find((r) => r[key] === name)?.n ?? 0);
      return {
        stores: { active: count(stores, 'status', 'active'), suspended: count(stores, 'status', 'suspended') },
        tenantsByPlan: {
          basic: count(plans, 'plan', 'basic'),
          pro: count(plans, 'plan', 'pro'),
          enterprise: count(plans, 'plan', 'enterprise'),
        },
        accounts: {
          customers: count(roles, 'role', 'customer'),
          merchants: count(roles, 'role', 'merchant'),
          admins: count(roles, 'role', 'admin'),
        },
        ordersToday: today,
      };
    },
  };
}
