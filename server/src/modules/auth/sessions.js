// Redis bookkeeping: brute-force counter and the set of session ids per account (for revocation).
import { redis } from '../../core/redis.js';

const MAX_FAILS = 5;
const LOCK_SECONDS = 15 * 60;
const SESSION_SECONDS = 7 * 24 * 3600;

const failKey = (email) => `login_fail:${email}`;
const setKey = (accountId) => `user_sessions:${accountId}`;

export async function isLocked(email) {
  return Number(await redis.get(failKey(email))) >= MAX_FAILS;
}

export async function registerFailure(email) {
  const n = await redis.incr(failKey(email));
  if (n === 1) await redis.expire(failKey(email), LOCK_SECONDS);
  return n;
}

export const clearFailures = (email) => redis.del(failKey(email));

export async function trackSession(accountId, sid) {
  await redis.multi().sAdd(setKey(accountId), sid).expire(setKey(accountId), SESSION_SECONDS).exec();
}

export const untrackSession = (accountId, sid) => redis.sRem(setKey(accountId), sid);

/** Delete every session of an account (used when an admin deactivates it). */
export async function revokeAll(accountId) {
  const sids = await redis.sMembers(setKey(accountId));
  if (sids.length) await redis.del(sids.map((sid) => `sess:${sid}`));
  await redis.del(setKey(accountId));
  return sids.length;
}
