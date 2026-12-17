import { withTransaction } from '../../core/db.js';
import { notFound, conflict } from '../../core/errors.js';
import { EVENTS, emit } from '../../core/events.js';
import { decodeCursor, page } from '../../core/pagination.js';
import { ORDER_STATUS, canMerchantTransition, nextMerchantStatuses, restoresStockOnCancel } from '../../core/orderStatus.js';
import * as repo from './orders.repository.js';

const customerDto = (r) => ({
  id: r.customer_id,
  name: `${r.first_name} ${r.last_name}`.trim(),
  email: r.email,
});

const summary = (r, storeId) => ({
  id: r.id,
  orderNumber: r.order_number,
  store: { id: storeId },
  status: r.status,
  currency: r.currency,
  total: r.total,
  itemCount: r.item_count,
  createdAt: r.created_at,
  customer: customerDto(r),
});

export async function listOrders(tenantId, storeId, f) {
  const cur = decodeCursor(f.cursor);
  const rows = await repo.listOrders(tenantId, storeId, {
    status: f.status, limit: f.limit, beforeId: cur ? cur.id : null,
  });
  const { items, nextCursor } = page(rows, f.limit, (r) => ({ id: r.id }));
  return { items: items.map((r) => summary(r, storeId)), nextCursor };
}

export async function getOrder(tenantId, storeId, id) {
  const row = await repo.findOrder(tenantId, storeId, id);
  if (!row) throw notFound('Order');
  const [items, payment] = await Promise.all([
    repo.findItems(tenantId, id),
    repo.findPayment(tenantId, id),
  ]);
  return {
    ...summary(row, storeId),
    subtotal: row.subtotal,
    shippingFee: row.shipping_fee,
    discount: row.discount,
    items: items.map((i) => ({
      productId: i.product_id, title: i.title, unitPrice: i.unit_price,
      quantity: i.quantity, lineTotal: i.line_total,
    })),
    shipping: { city: row.shipping_city, country: row.shipping_country },
    payment: payment ? { provider: payment.provider, status: payment.status } : null,
    nextStatuses: nextMerchantStatuses(row.status),
  };
}

export async function changeStatus(tenantId, storeId, id, to) {
  const restored = await withTransaction(async (tx) => {
    const order = await repo.lockOrder(tenantId, storeId, id, tx.query);
    if (!order) throw notFound('Order');
    if (!canMerchantTransition(order.status, to)) {
      throw conflict('INVALID_TRANSITION', `Cannot change order from ${order.status} to ${to}`);
    }
    await repo.setOrderStatus(tenantId, storeId, id, to, tx.query);
    if (to === ORDER_STATUS.DELIVERED) {
      await repo.capturePayment(tenantId, id, tx.query);
    }
    if (to === ORDER_STATUS.CANCELLED && restoresStockOnCancel(order.status)) {
      await repo.restoreStock(tenantId, id, tx.query);
      await repo.deleteAuthorizedPayment(tenantId, id, tx.query);
      return true;
    }
    return false;
  }, { tenantId });
  if (restored) {
    const items = await repo.findItems(tenantId, id);
    for (const i of items) emit(EVENTS.STOCK_CHANGED, { productId: i.product_id, storeId });
  }
  return { id, status: to };
}
