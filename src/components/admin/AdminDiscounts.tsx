/**
 * Admin discounts (PLAN C-46): every code with a pause / resume toggle, and a form to create one.
 * shortcut: codes made or paused here do not change checkout, which reads src/data/discounts.ts;
 * that waits for a backend.
 */
import { useState, type SyntheticEvent } from 'react';
import { useStore } from '@nanostores/react';
import { discountFormSchema, discountList } from '@/lib/admin';
import { formatDate, formatINR } from '@/lib/format';
import type { Discount } from '@/lib/schemas';
import { adminStore, updateAdmin } from '@/stores/admin';
import { showToast } from '@/stores/ui';
import { ErrorText, firstIssues, focusFirstInvalid, SentCard } from '../islands/formKit';
import AdminGate from './AdminGate';
import { card, cardTitle, td, th } from './parts';

type Field = 'code' | 'type' | 'value' | 'minOrder' | 'appliesTo' | 'startsAt' | 'endsAt';
const EMPTY: Record<Field, string> = {
  code: '',
  type: 'percent',
  value: '',
  minOrder: '0',
  appliesTo: 'all',
  startsAt: '',
  endsAt: '',
};

const amount = (d: Discount) =>
  d.type === 'percent' ? `${d.value}% off` : `${formatINR(d.value)} off`;

export default function AdminDiscounts({ discounts }: { discounts: Discount[] }) {
  const state = useStore(adminStore);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [created, setCreated] = useState('');

  const field = (name: Field) => ({
    id: `discount-${name}`,
    name,
    value: form[name],
    onChange: (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [name]: event.target.value })),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `discount-${name}-error` : undefined,
  });
  const error = (name: Field) => <ErrorText id={`discount-${name}-error`} message={errors[name]} />;
  const number = (value: string) => (value.trim() === '' ? undefined : Number(value));

  const toggle = (d: Discount) => {
    const next = d.status === 'active' ? 'paused' : 'active';
    updateAdmin((s) => ({ ...s, discountStatus: { ...s.discountStatus, [d.code]: next } }));
    showToast(`${d.code} ${next === 'active' ? 'is active' : 'is paused'}`);
  };

  const create = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = discountFormSchema.safeParse({
      ...form,
      value: number(form.value),
      minOrder: number(form.minOrder),
      startsAt: form.startsAt || undefined,
      endsAt: form.endsAt || undefined,
      status: 'active',
    });
    const taken =
      parsed.success &&
      discountList(discounts, adminStore.get()).some((d) => d.code === parsed.data.code);
    if (!parsed.success || taken) {
      setErrors(
        parsed.success
          ? { code: 'That code already exists' }
          : firstIssues<Field>(parsed.error.issues),
      );
      focusFirstInvalid();
      return;
    }
    const description =
      parsed.data.type === 'percent'
        ? `${parsed.data.value}% off`
        : `${formatINR(parsed.data.value)} off`;
    updateAdmin((s) => ({
      ...s,
      newDiscounts: [{ ...parsed.data, description }, ...s.newDiscounts],
    }));
    setErrors({});
    setForm(EMPTY);
    setCreated(parsed.data.code);
  };

  return (
    <AdminGate>
      {() => {
        const list = discountList(discounts, state);
        return (
          <div className="grid gap-lg xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
            <section className={`${card} min-w-0`} aria-labelledby="codes-title">
              <h2 id="codes-title" className={cardTitle}>
                Codes
              </h2>
              <div className="mt-sm overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr>
                      <th className={th}>Code</th>
                      <th className={th}>Offer</th>
                      <th className={`${th} hidden sm:table-cell`}>Dates</th>
                      <th className={th}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((d) => (
                      <tr key={d.code}>
                        <td className={`${td} font-medium`}>{d.code}</td>
                        <td className={td}>
                          {amount(d)}
                          <span className="block text-charcoal-muted">
                            {d.appliesTo === 'bundles' ? 'Bundles only' : 'Everything'}
                            {d.minOrder > 0 && ` · from ${formatINR(d.minOrder)}`}
                          </span>
                        </td>
                        <td className={`${td} hidden sm:table-cell`}>
                          {d.startsAt || d.endsAt
                            ? `${d.startsAt ? formatDate(d.startsAt) : 'Now'} – ${d.endsAt ? formatDate(d.endsAt) : 'no end'}`
                            : 'Always'}
                        </td>
                        <td className={td}>
                          <div className="flex flex-wrap items-center gap-xs">
                            <span
                              className={`badge ${d.status === 'active' ? 'badge-success' : 'badge-soft'}`}
                            >
                              {d.status === 'active' ? 'Active' : 'Paused'}
                            </span>
                            <button
                              type="button"
                              className="btn btn-text"
                              aria-label={`${d.status === 'active' ? 'Pause' : 'Resume'} ${d.code}`}
                              onClick={() => toggle(d)}
                            >
                              {d.status === 'active' ? 'Pause' : 'Resume'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-sm font-body text-small text-charcoal-muted">
                Demo: checkout still uses the shop&rsquo;s own codes.
              </p>
            </section>

            <section className={`${card} h-fit`} aria-labelledby="new-code-title">
              <h2 id="new-code-title" className={cardTitle}>
                New code
              </h2>
              {created && (
                <div className="mt-sm">
                  <SentCard title={`${created} created`} heading="h3">
                    <button type="button" className="btn btn-text" onClick={() => setCreated('')}>
                      Create another
                    </button>
                  </SentCard>
                </div>
              )}
              {!created && (
                <form noValidate onSubmit={create} className="mt-sm flex flex-col gap-md">
                  <div>
                    <label htmlFor="discount-code" className="field-label">
                      Code
                    </label>
                    <input
                      {...field('code')}
                      className="field-input uppercase"
                      autoComplete="off"
                    />
                    {error('code')}
                  </div>
                  <div className="grid grid-cols-2 gap-sm">
                    <div>
                      <label htmlFor="discount-type" className="field-label">
                        Type
                      </label>
                      <select {...field('type')} className="field-input">
                        <option value="percent">Percent</option>
                        <option value="fixed">Rupees</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="discount-value" className="field-label">
                        {form.type === 'percent' ? 'Percent off' : 'Rupees off'}
                      </label>
                      <input {...field('value')} inputMode="numeric" className="field-input" />
                      {error('value')}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-sm">
                    <div>
                      <label htmlFor="discount-minOrder" className="field-label">
                        Minimum order (₹)
                      </label>
                      <input {...field('minOrder')} inputMode="numeric" className="field-input" />
                      {error('minOrder')}
                    </div>
                    <div>
                      <label htmlFor="discount-appliesTo" className="field-label">
                        Applies to
                      </label>
                      <select {...field('appliesTo')} className="field-input">
                        <option value="all">Everything</option>
                        <option value="bundles">Bundles only</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-sm">
                    <div>
                      <label htmlFor="discount-startsAt" className="field-label">
                        Starts
                      </label>
                      <input {...field('startsAt')} type="date" className="field-input" />
                    </div>
                    <div>
                      <label htmlFor="discount-endsAt" className="field-label">
                        Ends
                      </label>
                      <input {...field('endsAt')} type="date" className="field-input" />
                      {error('endsAt')}
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary self-start">
                    Create code
                  </button>
                </form>
              )}
            </section>
          </div>
        );
      }}
    </AdminGate>
  );
}
