/**
 * Admin bundles: set each bundle's price. The saving is worked out from its parts' own prices.
 * shortcut: prices set here stay in this browser and the shop still charges the prices in
 * src/data/bundles.ts; a backend will make them real, and let new bundles be added here.
 */
import { useState, type SyntheticEvent } from 'react';
import { useStore } from '@nanostores/react';
import { bundlePriceError, bundleView, setBundlePrice } from '@/lib/admin';
import { formatINR } from '@/lib/format';
import type { Bundle } from '@/lib/schemas';
import { adminStore, updateAdmin } from '@/stores/admin';
import { showToast } from '@/stores/ui';
import { ErrorText } from '../islands/formKit';
import AdminGate from './AdminGate';
import { card, cardTitle } from './parts';

export default function AdminBundles({ bundles }: { bundles: Bundle[] }) {
  const state = useStore(adminStore);
  return (
    <AdminGate>
      {() => (
        <>
          <ul className="grid gap-lg lg:grid-cols-2 xl:grid-cols-3">
            {bundles.map((bundle) => (
              <li key={bundle.slug}>
                <BundleCard bundle={bundle} view={bundleView(bundle, state)} />
              </li>
            ))}
          </ul>
          <p className="mt-md font-body text-small text-charcoal-muted">
            Demo: the shop still charges its own bundle prices.
          </p>
        </>
      )}
    </AdminGate>
  );
}

function BundleCard({ bundle, view }: { bundle: Bundle; view: ReturnType<typeof bundleView> }) {
  const [price, setPrice] = useState(String(view.price));
  const [error, setError] = useState('');
  const id = `bundle-${bundle.slug}-price`;
  const worth = bundle.compareAtPrice ?? bundle.price;

  const save = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = price.trim() === '' ? Number.NaN : Number(price);
    const problem = bundlePriceError(value, worth);
    setError(problem ?? '');
    if (problem) {
      document.getElementById(id)?.focus();
      return;
    }
    updateAdmin((state) => setBundlePrice(state, bundle, value));
    showToast(`${bundle.name} is now ${formatINR(value)}`, 'success');
  };
  const useShopPrice = () => {
    setPrice(String(bundle.price));
    setError('');
    updateAdmin((state) => setBundlePrice(state, bundle, bundle.price));
    showToast(`${bundle.name} is back to ${formatINR(bundle.price)}`);
  };

  return (
    <section
      className={`${card} flex h-full flex-col gap-sm`}
      aria-labelledby={`bundle-${bundle.slug}-title`}
    >
      <h2 id={`bundle-${bundle.slug}-title`} className={cardTitle}>
        {bundle.name}
      </h2>
      <ul className="font-body text-small text-charcoal-muted">
        {bundle.contents.map((part) => (
          <li key={part}>{part}</li>
        ))}
      </ul>
      <dl className="grid grid-cols-[1fr_auto] gap-x-sm gap-y-xs font-body text-small">
        <dt className="text-charcoal-muted">Bought alone</dt>
        <dd className="text-right tabular-nums">{formatINR(worth)}</dd>
        <dt className="text-charcoal-muted">Bundle price</dt>
        <dd className="text-right font-medium tabular-nums">
          {formatINR(view.price)}
          {view.edited && <span className="block font-normal text-charcoal-muted">changed</span>}
        </dd>
        <dt className="text-charcoal-muted">Saving</dt>
        <dd className="text-right tabular-nums">{formatINR(view.savings)}</dd>
      </dl>
      <form noValidate onSubmit={save} className="mt-auto flex flex-col gap-sm">
        <div>
          <label htmlFor={id} className="field-label">
            New price (₹)
          </label>
          <input
            id={id}
            inputMode="numeric"
            className="field-input"
            value={price}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => setPrice(event.target.value)}
          />
          <ErrorText id={`${id}-error`} message={error} />
        </div>
        <div className="flex flex-wrap gap-sm">
          <button type="submit" className="btn btn-primary">
            Save price
          </button>
          {view.edited && (
            <button type="button" className="btn btn-text" onClick={useShopPrice}>
              Use shop price ({formatINR(bundle.price)})
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
