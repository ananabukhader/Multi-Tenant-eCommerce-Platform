// Session layer (Redis): brute-force counter and the set of session ids per account (for revocation).

const MAX_FAILS = 5;
const LOCK_SECONDS = 15 * 60;
const SESSION_SECONDS = 7 * 24 * 3600;

const failKey = (email) => `login_fail:${email}`;
const setKey = (accountId) => `user_sessions:${accountId}`;

/**
 * @param {{ redis: import('redis').RedisClientType }} deps
 */
export function createAuthSessions({ redis }) {
  return {
    async isLocked(email) {
      return Number(await redis.get(failKey(email))) >= MAX_FAILS;
    },

    async registerFailure(email) {
      const n = await redis.incr(failKey(email));
      if (n === 1) await redis.expire(failKey(email), LOCK_SECONDS);
      return n;
    },

    clearFailures: (email) => redis.del(failKey(email)),

    async trackSession(accountId, sid) {
      await redis.multi().sAdd(setKey(accountId), sid).expire(setKey(accountId), SESSION_SECONDS).exec();
    },

    untrackSession: (accountId, sid) => redis.sRem(setKey(accountId), sid),

    /** Delete every session of an account (used when an admin deactivates it). */
    async revokeAll(accountId) {
      const sids = await redis.sMembers(setKey(accountId));
      if (sids.length) await redis.del(sids.map((sid) => `sess:${sid}`));
      await redis.del(setKey(accountId));
      return sids.length;
    },
  };
}
