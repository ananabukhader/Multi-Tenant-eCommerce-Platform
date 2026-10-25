// Session → req.user. Shape (set by Yaman's login):
//   { id, name, role, tenantId, storeIds, storeId }
//   id = souqly_app.accounts.id; tenantId/storeIds/storeId only for merchants (storeId = active store).
// DEV ONLY: header X-Dev-User: role:accountId[:tenantId:storeId] (DEV_AUTH=true), e.g. merchant:3:1:1
import { config } from '../../config.js';
import { unauthorized, forbidden } from '../errors.js';

const ROLES = ['customer', 'merchant', 'admin'];

export function loadUser(req, _res, next) {
  req.user = req.session?.user || null;
  if (!req.user && config.devAuth) {
    const h = req.get('x-dev-user');
    if (h) {
      const [role, id, tenantId, storeId] = h.split(':');
      if (ROLES.includes(role) && Number(id) > 0) {
        const isMerchant = role === 'merchant' && Number(tenantId) > 0 && Number(storeId) > 0;
        req.user = {
          id: Number(id),
          role,
          tenantId: isMerchant ? Number(tenantId) : null,
          storeId: isMerchant ? Number(storeId) : null,
          storeIds: isMerchant ? [Number(storeId)] : [],
          name: `dev-${role}-${id}`,
          dev: true,
        };
      }
    }
  }
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized());
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden());
  next();
};

/**
 * Merchant-only routes. Sets req.tenantId and req.storeId — the ONLY allowed source of tenant ids.
 * Every merchant query: WHERE tenant_id = ? AND store_id = ?
 */
export function requireMerchant(req, _res, next) {
  const u = req.user;
  if (!u) return next(unauthorized());
  if (u.role !== 'merchant' || !u.tenantId || !u.storeId) return next(forbidden('Merchant account required'));
  req.tenantId = u.tenantId;
  req.storeId = u.storeId;
  next();
}
