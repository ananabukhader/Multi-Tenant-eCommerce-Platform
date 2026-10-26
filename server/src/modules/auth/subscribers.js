// Revoke all sessions of an account when an admin deactivates it (event from the admin module).
import { on, EVENTS } from '../../core/events.js';
import { logger } from '../../core/logger.js';
import { revokeAll } from './sessions.js';

export function register() {
  on(EVENTS.USER_DEACTIVATED, async ({ userId }) => {
    const n = await revokeAll(userId);
    logger.info('sessions revoked', { accountId: userId, count: n });
  });
}
