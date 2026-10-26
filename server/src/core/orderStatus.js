// Single source of truth for the order lifecycle (customer orders and merchant order management).
// Values are the real course enum: orders.status ENUM('pending','paid','fulfilled','shipped','delivered','cancelled','refunded')
export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  PAID: 'paid',           // for cash-on-delivery: "confirmed by merchant"
  FULFILLED: 'fulfilled', // packed
  SHIPPED: 'shipped',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
  REFUNDED: 'refunded',   // exists in course data; read-only for us
});

const S = ORDER_STATUS;
const MERCHANT_NEXT = {
  [S.PENDING]: [S.PAID, S.CANCELLED],
  [S.PAID]: [S.FULFILLED, S.CANCELLED],
  [S.FULFILLED]: [S.SHIPPED],
  [S.SHIPPED]: [S.DELIVERED],
  [S.DELIVERED]: [],
  [S.CANCELLED]: [],
  [S.REFUNDED]: [],
};

export const canMerchantTransition = (from, to) => (MERCHANT_NEXT[from] || []).includes(to);
export const nextMerchantStatuses = (from) => MERCHANT_NEXT[from] || [];
export const canCustomerCancel = (status) => status === S.PENDING;
/** Cancelling (by anyone) must restore stock and delete the authorized cod payment. */
export const restoresStockOnCancel = (from) => from === S.PENDING || from === S.PAID;
export const isValidStatus = (s) => Object.values(S).includes(s);
/** Statuses counted as revenue in sales reports. */
export const REVENUE_STATUSES = [S.PAID, S.FULFILLED, S.SHIPPED, S.DELIVERED];
