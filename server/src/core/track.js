// OPTIONAL (P3): write behaviour events into the course `events` table, fire-and-forget.
// Visitor id = 32-hex cookie `souqly_vid` (events.session_id is CHAR(32)), set by visitorId middleware.
import { randomBytes } from 'node:crypto';
import { query } from './db.js';
import { logger } from './logger.js';

export function visitorId(req, res, next) {
  let vid = req.cookies?.souqly_vid;
  if (!/^[0-9a-f]{32}$/.test(vid || '')) {
    vid = randomBytes(16).toString('hex');
    res.cookie('souqly_vid', vid, { httpOnly: true, sameSite: 'lax', maxAge: 365 * 24 * 3600 * 1000 });
  }
  req.visitorId = vid;
  next();
}

const deviceOf = (ua = '') => (/mobile|android|iphone/i.test(ua) ? 'mobile' : /ipad|tablet/i.test(ua) ? 'tablet' : 'desktop');

/**
 * track(req, { type, tenantId, storeId, productId?, orderId?, customerId?, properties? })
 * type ∈ page_view|product_view|search|add_to_cart|remove_from_cart|checkout_started|order_placed
 */
export function track(req, { type, tenantId, storeId, productId = null, orderId = null, customerId = null, properties = null }) {
  query(
    `INSERT INTO events (tenant_id, store_id, customer_id, session_id, event_type, product_id, order_id,
                         device, country_code, properties, occurred_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(3))`,
    [tenantId, storeId, customerId, req.visitorId || '0'.repeat(32), type, productId, orderId,
      deviceOf(req.get('user-agent')), 'PS', properties ? JSON.stringify(properties) : null],
  ).catch((err) => logger.warn('track failed', { type, error: err.message }));
}
