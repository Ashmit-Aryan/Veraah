/**
 * Admin discounts (PLAN C-46): every code with its Delete button, and a form to create one. A code
 * that was paused before (there is no Pause any more) can be resumed.
 * Checkout asks the backend about a code, so a change here counts at once.
 */
import { useState, type SyntheticEvent } from 'react';
import { createDiscount, deleteDiscount, getAdminDiscounts, patchDiscount } from '@/lib/api';
import { discountFormSchema } from '@/lib/admin';
import { formatDate, formatINR } from '@/lib/format';
import type { AdminDiscount, Discount } from '@/lib/schemas';
import { ErrorText, firstIssues, focusFirstInvalid, SentCard } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import DeleteButton from './DeleteButton';
import { card, cardTitle, Loaded, td, th } from './parts';
import { useSave } from './useSave';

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

const usesLabel = ({ uses }: AdminDiscount) =>
  uses === 0 ? 'Not used yet' : `Used in ${uses} ${uses === 1 ? 'order' : 'orders'}`;

export default function AdminDiscounts() {
  return (
    <AdminGate loading="table">
      <Discounts />
    </AdminGate>
  );
}

function Discounts() {
  const loaded = useLoad('discounts', getAdminDiscounts);
  const { save, saving } = useSave();
  const [form, setForm] = useState(EMPTY);
  const [firstOrder, setFirstOrder] = useState(false);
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

  const resume = async ({ code }: Discount) => {
    if (!(await save(() => patchDiscount(code, 'active'), `${code} is active`))) loaded.reload();
  };

  const create = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = discountFormSchema.safeParse({
      ...form,
      firstOrder,
      value: number(form.value),
      minOrder: number(form.minOrder),
      startsAt: form.startsAt || undefined,
      endsAt: form.endsAt || undefined,
      status: 'active',
    });
    const problems = parsed.success
      ? await save(() => createDiscount(parsed.data), `${parsed.data.code} created`)
      : firstIssues<Field>(parsed.error.issues);
    if (!parsed.success || problems) {
      focusFirstInvalid(() => setErrors(problems ?? {}));
      return;
    }
    setErrors({});
    loaded.reload();
    setForm(EMPTY);
    setFirstOrder(false);
    setCreated(parsed.data.code);
  };

  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="table" />}>
      {(list) => {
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
                            {d.firstOrder && ' · first order only'}
                          </span>
                          <span className="block text-charcoal-muted">{usesLabel(d)}</span>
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
                            {d.status === 'paused' && (
                              <button
                                type="button"
                                className="btn btn-text"
                                aria-label={`Resume ${d.code}`}
                                disabled={saving}
                                onClick={() => void resume(d)}
                              >
                                Resume
                              </button>
                            )}
                            <DeleteButton
                              name={d.code}
                              action={() => deleteDiscount(d.code)}
                              onDeleted={loaded.reload}
                            >
                              It stops working at once, and bags that use it go back to the full
                              price. Past orders keep their discount.
                            </DeleteButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className={`${card} h-fit`} aria-labelledby="new-code-title">
              <h2 id="new-code-title" className={cardTitle}>
                New code
              </h2>
              <p className="mt-xs font-body text-small text-charcoal-muted">
                Each customer can use a code once. We know a customer by their account, email, phone
                or address. If you cancel or refund the order, they can use the code again.
              </p>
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
                <form
                  noValidate
                  onSubmit={(event) => void create(event)}
                  className="mt-sm flex flex-col gap-md"
                >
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
                  <label className="flex min-h-[44px] items-center gap-sm font-body text-small">
                    <input
                      type="checkbox"
                      checked={firstOrder}
                      onChange={(event) => setFirstOrder(event.target.checked)}
                      className="h-5 w-5 shrink-0 accent-burgundy"
                    />
                    Only for a customer’s first order
                  </label>
                  <button type="submit" className="btn btn-primary self-start" disabled={saving}>
                    Create code
                  </button>
                </form>
              )}
            </section>
          </div>
        );
      }}
    </Loaded>
  );
}
