// Event listeners for auth. Loaded automatically by app.js (register()).
// Revoke all sessions of an account when an admin deactivates it (event from the admin module).
import { on as onEvent, EVENTS } from '../../core/events.js';
import { redis } from '../../core/redis.js';
import { logger } from '../../core/logger.js';
import { createAuthSessions } from './auth.sessions.js';

export function registerAuthSubscribers({ on, sessions, logger: log }) {
  on(EVENTS.USER_DEACTIVATED, async ({ userId }) => {
    const n = await sessions.revokeAll(userId);
    log.info('sessions revoked', { accountId: userId, count: n });
  });
}

export function register() {
  registerAuthSubscribers({ on: onEvent, sessions: createAuthSessions({ redis }), logger });
}
