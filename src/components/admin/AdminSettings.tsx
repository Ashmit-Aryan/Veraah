/** Admin settings: the fees, delivery times, returns, contact details and announcement bar. */
import { useState, type SyntheticEvent } from 'react';
import { getSettings, saveSettings } from '@/lib/api';
import { settingsSchema, type ShopSettings } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { card, cardTitle, Loaded } from './parts';
import { useSave } from './useSave';

export default function AdminSettings() {
  return (
    <AdminGate>
      <SettingsLoader />
    </AdminGate>
  );
}

function SettingsLoader() {
  const loaded = useLoad('settings', getSettings);
  return <Loaded from={loaded}>{(settings) => <SettingsForm settings={settings} />}</Loaded>;
}

/**
 * Each field's name is its place in the settings. The tax settings are left out: they are saved, but
 * nothing in the shop reads them yet.
 */
const GROUPS: { title: string; fields: [name: string, label: string][] }[] = [
  {
    title: 'Shipping',
    fields: [
      ['shipping.freeShippingThreshold', 'Free standard shipping from (₹)'],
      ['shipping.standardFee', 'Standard fee (₹)'],
      ['shipping.standardEtaDays.min', 'Standard, fastest (business days)'],
      ['shipping.standardEtaDays.max', 'Standard, slowest (business days)'],
      ['shipping.expressFee', 'Express fee (₹)'],
      ['shipping.expressEtaDays.min', 'Express, fastest (business days)'],
      ['shipping.expressEtaDays.max', 'Express, slowest (business days)'],
      ['shipping.codFee', 'Cash on delivery fee (₹)'],
      ['shipping.dispatchWindowHours', 'Dispatched within (hours)'],
      ['shipping.shipsFrom', 'Ships from'],
      ['shipping.courier', 'Couriers'],
    ],
  },
  {
    title: 'Returns',
    fields: [
      ['returns.windowDays', 'Return window (days)'],
      ['returns.damagedReportWindowHours', 'Report damage within (hours)'],
      ['returns.pickupWindowHours', 'Pickup scheduled within (hours)'],
      ['returns.refundTimeline', 'How long refunds take'],
      ['returns.waxSealIntact', 'The wax seal must be unbroken'],
    ],
  },
  {
    title: 'Contact',
    fields: [
      ['contact.supportEmail', 'Support email'],
      ['contact.instagramHandle', 'Instagram name'],
      ['contact.instagramUrl', 'Instagram address'],
    ],
  },
  {
    title: 'Announcement bar',
    fields: [
      ['announcement.show', 'Show the bar at the top of every shop page'],
      ['announcement.text', 'Text (empty: the free shipping message)'],
    ],
  },
];

type Tree = { [key: string]: Tree | string | number | boolean | undefined };
const valueAt = (tree: Tree, name: string) =>
  name.split('.').reduce<Tree[string]>((at, key) => (at as Tree)[key], tree);

function SettingsForm({ settings: { payments, ...settings } }: { settings: ShopSettings }) {
  const { save: send, saving } = useSave();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = structuredClone<Tree>(settings);
    for (const [name] of GROUPS.flatMap((group) => group.fields)) {
      const typed = String(form.get(name) ?? '').trim();
      const old = valueAt(next, name);
      const keys = name.split('.');
      const parent = valueAt(next, keys.slice(0, -1).join('.')) as Tree;
      parent[keys.at(-1)!] =
        typeof old === 'boolean'
          ? form.has(name)
          : typeof old === 'number'
            ? typed === ''
              ? undefined
              : Number(typed)
            : typed;
    }
    const parsed = settingsSchema.safeParse(next);
    const problems = parsed.success
      ? await send(() => saveSettings(parsed.data), 'Settings saved')
      : Object.fromEntries(
          parsed.error.issues.toReversed().map((issue) => [issue.path.join('.'), issue.message]),
        );
    if (problems) focusFirstInvalid(() => setErrors(problems));
    else setErrors({});
  };

  return (
    <form noValidate className="flex flex-col gap-lg" onSubmit={(event) => void save(event)}>
      <div className="grid gap-lg lg:grid-cols-2">
        {GROUPS.map(({ title, fields }) => (
          <fieldset key={title} className={card}>
            <legend className="sr-only">{title}</legend>
            <h2 className={cardTitle} aria-hidden="true">
              {title}
            </h2>
            <div className="mt-sm grid gap-md sm:grid-cols-2">
              {fields.map(([name, label]) => {
                const value = valueAt(settings, name);
                if (typeof value === 'boolean') {
                  return (
                    <label
                      key={name}
                      className="flex min-h-[44px] items-center gap-sm font-body text-small sm:col-span-2"
                    >
                      <input
                        type="checkbox"
                        name={name}
                        defaultChecked={value}
                        className="h-5 w-5 shrink-0 accent-burgundy"
                      />
                      {label}
                    </label>
                  );
                }
                return (
                  <div key={name}>
                    <label htmlFor={name} className="field-label">
                      {label}
                    </label>
                    <input
                      id={name}
                      name={name}
                      className="field-input"
                      inputMode={typeof value === 'number' ? 'decimal' : undefined}
                      defaultValue={String(value)}
                      aria-invalid={errors[name] ? true : undefined}
                      aria-describedby={errors[name] ? `${name}-error` : undefined}
                    />
                    <ErrorText id={`${name}-error`} message={errors[name]} />
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}
      </div>
      <p className="font-body text-small text-charcoal-muted">
        {payments.demo
          ? 'Online payments are pretend for now: orders are marked paid, but no money moves.'
          : payments.methods.every((method) => method === 'cod')
            ? 'Only cash on delivery is offered: no payment provider is connected yet.'
            : 'Online payments go through your payment provider.'}{' '}
        How shoppers can pay is set on the server, not here.
      </p>
      <button type="submit" className="btn btn-primary self-start" disabled={saving}>
        Save settings
      </button>
    </form>
  );
}
