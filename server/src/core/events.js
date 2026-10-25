// In-process event bus. Modules communicate ONLY through events (never by importing each other).
// Emitting never fails, even if no one listens or a listener throws.
import { EventEmitter } from 'node:events';
import { logger } from './logger.js';

export const EVENTS = Object.freeze({
  PRODUCT_CHANGED: 'product.changed',         // { productId, storeId, action: 'upsert'|'deactivate' }
  STOCK_CHANGED: 'stock.changed',             // { productId, storeId }
  STORE_STATUS_CHANGED: 'store.status_changed', // { storeId, status }
  USER_DEACTIVATED: 'user.deactivated',       // { userId }
});

const bus = new EventEmitter();
bus.setMaxListeners(50);

export function emit(event, payload) {
  try { bus.emit(event, payload); }
  catch (err) { logger.error('event listener failed', { event, error: err.message }); }
}

/** Register a (possibly async) listener; its errors are logged, never propagated. */
export function on(event, handler) {
  bus.on(event, (payload) => {
    Promise.resolve()
      .then(() => handler(payload))
      .catch((err) => logger.error('event handler failed', { event, error: err.message }));
  });
}
