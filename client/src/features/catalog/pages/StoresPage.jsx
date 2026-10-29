import { useSearchParams } from 'react-router-dom';
import { Search, Store as StoreIcon } from 'lucide-react';
import { listAllStores } from '../catalogApi.js';
import { useAsync, useDocumentTitle, errorMessage } from '../ui/hooks.js';
import { t, tn } from '../ui/i18n.js';
import { StoreCard } from '../ui/StoreCard.jsx';
import { Button, EmptyState, ErrorState, Input, Skeleton } from '../ui/ui.jsx';

export default function StoresPage() {
  useDocumentTitle(t('Stores'));
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const { data, error, reload } = useAsync(() => listAllStores(), []);

  // The whole list (about 200 stores) is loaded once, so filtering by name happens in the browser.
  const needle = q.trim().toLowerCase();
  const shown = data?.filter((s) => !needle || s.name.toLowerCase().includes(needle)) ?? [];

  const update = (value) => {
    const next = new URLSearchParams(params);
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true });
  };

  return (
    <div className="container-page py-6 sm:py-10">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-4xl font-semibold text-ink sm:text-5xl">{t('Stores')}</h1>
          <p className="mt-3 max-w-lg text-[15px] text-muted">{t('Independent sellers, each with their own catalogue, prices and currency.')}</p>
        </div>
        <Input containerClassName="w-full lg:w-80" leftIcon={<Search />} placeholder={t('Search stores')} value={q} onChange={(e) => update(e.target.value)} aria-label={t('Search stores')} />
      </div>

      <div className="mt-10">
        {error ? (
          <ErrorState message={errorMessage(error)} onRetry={reload} />
        ) : !data ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-64 rounded-3xl" />)}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            icon={StoreIcon}
            title={t('No stores match')}
            description={t('Nothing found for “{q}”. Check the spelling or show every store.', { q })}
            action={<Button variant="outline" onClick={() => update('')}>{t('Show all stores')}</Button>}
          />
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {shown.map((s) => <StoreCard key={s.id} store={s} />)}
            </div>
            <p className="mt-10 text-sm text-muted">{tn(shown.length, '{n} store', '{n} stores')}</p>
          </>
        )}
      </div>
    </div>
  );
}
