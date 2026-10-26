import bcrypt from 'bcrypt';
import * as repo from './repository.js';
import * as sessions from './sessions.js';
import { AppError, conflict, notFound } from '../../core/errors.js';
import { logger } from '../../core/logger.js';

const BCRYPT_COST = 12;
// Compared against when the email does not exist, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', BCRYPT_COST);

const invalidCredentials = () => new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');

/** Build the session user: { id, name, role, tenantId, storeIds, storeId }. */
async function buildSessionUser(account) {
  const user = {
    id: Number(account.id),
    name: `${account.firstName} ${account.lastName}`.trim(),
    role: account.role,
    tenantId: null,
    storeIds: [],
    storeId: null,
  };
  if (account.role === 'merchant') {
    if (!account.tenantId) throw new AppError(403, 'ACCOUNT_DISABLED', 'Merchant account has no tenant');
    const stores = (await repo.storesOfTenant(account.tenantId)).filter((s) => s.status === 'active');
    if (!stores.length) throw new AppError(403, 'ACCOUNT_DISABLED', 'All stores of this merchant are suspended');
    user.tenantId = Number(account.tenantId);
    user.storeIds = stores.map((s) => Number(s.id));
    user.storeId = user.storeIds[0];
  }
  return user;
}

export async function register(input) {
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);
  try {
    const id = await repo.insertCustomerAccount({ ...input, passwordHash });
    logger.info('account registered', { accountId: id });
    return buildSessionUser({ id, role: 'customer', firstName: input.firstName, lastName: input.lastName });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
    throw err;
  }
}

export async function login({ email, password }) {
  if (await sessions.isLocked(email)) {
    throw new AppError(423, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in 15 minutes.');
  }
  const account = await repo.findAccountByEmail(email);
  const ok = await bcrypt.compare(password, account?.passwordHash || DUMMY_HASH);
  if (!account || !ok) {
    const fails = await sessions.registerFailure(email);
    logger.warn('login failed', { fails });
    throw invalidCredentials();
  }
  if (!account.isActive) throw new AppError(403, 'ACCOUNT_DISABLED', 'This account is disabled');
  const user = await buildSessionUser(account);
  await sessions.clearFailures(email);
  return user;
}

export async function myStores(tenantId) {
  const rows = await repo.storesOfTenant(tenantId);
  return rows.map((s) => ({ id: Number(s.id), name: s.name, slug: s.slug, currency: s.currency, status: s.status }));
}

export async function switchActiveStore(user, storeId) {
  if (!user.storeIds.includes(storeId)) throw notFound('Store');
  const store = (await repo.storesOfTenant(user.tenantId)).find((s) => Number(s.id) === storeId);
  if (!store || store.status !== 'active') throw notFound('Store');
  return { ...user, storeId };
}
