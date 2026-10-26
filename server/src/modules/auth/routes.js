// OWNER: Yaman — UC-04 Register, UC-05 Sign In / Sign Out. See docs/API_CONTRACT.md → Auth.
import { Router } from 'express';
import { validate } from '../../core/middleware/validate.js';
import { requireAuth, requireMerchant } from '../../core/middleware/auth.js';
import { registerBody, loginBody, activeStoreBody } from './schemas.js';
import * as service from './service.js';
import * as sessions from './sessions.js';

export const basePath = '/api/auth';
export const router = Router();

const COOKIE = 'souqly.sid';

// express-session's callback APIs as promises
const regenerate = (req) => new Promise((ok, fail) => req.session.regenerate((e) => (e ? fail(e) : ok())));
const save = (req) => new Promise((ok, fail) => req.session.save((e) => (e ? fail(e) : ok())));
const destroy = (req) => new Promise((ok, fail) => req.session.destroy((e) => (e ? fail(e) : ok())));

/** New session id (prevents session fixation), store the user, remember the sid for revocation. */
async function startSession(req, user) {
  await regenerate(req);
  req.session.user = user;
  await save(req);
  await sessions.trackSession(user.id, req.sessionID);
  req.user = user;
}

const publicUser = (u) => ({ id: u.id, name: u.name, role: u.role, tenantId: u.tenantId, storeId: u.storeId, storeIds: u.storeIds });

router.post('/register', validate({ body: registerBody }), async (req, res, next) => {
  try {
    const user = await service.register(req.body);
    await startSession(req, user); // signed in right after registering
    res.status(201).json({ data: { user: publicUser(user) } });
  } catch (e) { next(e); }
});

router.post('/login', validate({ body: loginBody }), async (req, res, next) => {
  try {
    const user = await service.login(req.body);
    await startSession(req, user);
    res.json({ data: { user: publicUser(user) } });
  } catch (e) { next(e); }
});

router.post('/logout', async (req, res, next) => {
  try {
    const u = req.session?.user;
    if (u) {
      await sessions.untrackSession(u.id, req.sessionID);
      await destroy(req);
    }
    res.clearCookie(COOKIE);
    res.status(204).end();
  } catch (e) { next(e); }
});

router.get('/my-stores', requireMerchant, async (req, res, next) => {
  try {
    res.json({ data: await service.myStores(req.tenantId) });
  } catch (e) { next(e); }
});

router.post('/active-store', requireAuth, requireMerchant, validate({ body: activeStoreBody }), async (req, res, next) => {
  try {
    const user = await service.switchActiveStore(req.user, req.body.storeId);
    if (req.session.user) { req.session.user = user; await save(req); } // dev-header users have no session
    res.json({ data: { user: publicUser(user) } });
  } catch (e) { next(e); }
});
