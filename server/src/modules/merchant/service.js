import { withTransaction } from '../../core/db.js';
import { notFound } from '../../core/errors.js';
import * as repo from './repository.js';

const toDto = (r) => ({
  id: r.id,
  name: r.name,
  slug: r.slug,
  currency: r.currency,
  status: r.status,
  description: r.description,
  logoUrl: r.logo_url,
  contactEmail: r.contact_email,
  contactPhone: r.contact_phone,
});

export async function getStore(tenantId, storeId) {
  const row = await repo.findStore(tenantId, storeId);
  if (!row) throw notFound('Store');
  return toDto(row);
}

export async function updateStore(tenantId, storeId, input) {
  await withTransaction(async (tx) => {
    const existing = await repo.findStore(tenantId, storeId, tx.query);
    if (!existing) throw notFound('Store');
    await repo.updateStoreName(tenantId, storeId, input.name, tx.query);
    await repo.upsertStoreSettings(storeId, {
      description: input.description ?? null,
      logoUrl: input.logoUrl ?? null,
      contactEmail: input.contactEmail ?? null,
      contactPhone: input.contactPhone ?? null,
    }, tx.query);
  }, { tenantId });
  return getStore(tenantId, storeId);
}
