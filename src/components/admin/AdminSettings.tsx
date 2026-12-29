/** Admin settings: the fees, delivery times, refunds, contact details and announcement bar. */
import { useState, type SyntheticEvent } from 'react';
import { getSettings, saveSettings } from '@/lib/api';
import { settingsSchema, type ShopSettings } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { useLoad } from '../islands/useLoad';
import AdminGate from './AdminGate';
import { AdminSkeleton } from './AdminSkeleton';
import AdminSignature from './AdminSignature';
import AdminWhatsApp from './AdminWhatsApp';
import AnnouncementsEditor, { rowsOf } from './AnnouncementsEditor';
import { card, cardTitle, Loaded } from './parts';
import { useSave } from './useSave';

export default function AdminSettings() {
  return (
    <AdminGate loading="form">
      <div className="flex flex-col gap-lg">
        <SettingsLoader />
        <AdminWhatsApp />
        <AdminSignature />
      </div>
    </AdminGate>
  );
}

function SettingsLoader() {
  const loaded = useLoad('settings', getSettings);
  return (
    <Loaded from={loaded} shapes={<AdminSkeleton kind="form" />}>
      {(settings) => <SettingsForm settings={settings} />}
    </Loaded>
  );
}

/** Each field's name is its place in the settings. */
const GROUPS: { title: string; fields: [name: string, label: string][] }[] = [
  {
    title: 'Shipping',
    fields: [
      ['shipping.freeShippingThreshold', 'Free delivery from (₹)'],
      ['shipping.standardFee', 'Delivery fee (₹)'],
      ['shipping.dispatchDays.min', 'Making an order, fastest (business days)'],
      ['shipping.dispatchDays.max', 'Making an order, slowest (business days)'],
      ['shipping.standardEtaDays.min', 'On the way, fastest (business days)'],
      ['shipping.standardEtaDays.max', 'On the way, slowest (business days)'],
      ['shipping.shipsFrom', 'Ships from'],
      ['shipping.courier', 'Couriers'],
    ],
  },
  {
    title: 'Cancelling and refunds',
    fields: [
      ['returns.cancelWindowHours', 'An order can be cancelled within (hours)'],
      ['returns.damagedReportWindowHours', 'Report a damaged or wrong parcel within (hours)'],
      ['returns.refundTimeline', 'How long refunds take'],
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
    title: 'Who runs the shop (everyone can see this)',
    fields: [
      ['seller.name', 'Your legal name (you also handle complaints)'],
      ['seller.phone', 'Phone number'],
      ['seller.address', 'Address'],
    ],
  },
  {
    title: 'Announcement bar',
    fields: [
      ['announcement.show', 'Show the bar at the top of every shop page'],
      // The announcements themselves: AnnouncementsEditor.
    ],
  },
];

type Tree = { [key: string]: Tree | string | number | boolean | unknown[] | undefined };
const valueAt = (tree: Tree, name: string) =>
  name.split('.').reduce<Tree[string]>((at, key) => (at as Tree)[key], tree);

function SettingsForm({ settings: { payments, ...settings } }: { settings: ShopSettings }) {
  const { save: send, saving } = useSave();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [announcements, setAnnouncements] = useState(() => rowsOf(settings.announcement.messages));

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
    (next.announcement as Tree).messages = announcements.map(({ text, hidden }) => ({
      text,
      hidden,
    }));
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
                  <div
                    key={name}
                    className={name === 'seller.address' ? 'sm:col-span-2' : undefined}
                  >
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
              {title === 'Announcement bar' && (
                <AnnouncementsEditor
                  rows={announcements}
                  onChange={setAnnouncements}
                  errors={errors}
                />
              )}
            </div>
          </fieldset>
        ))}
      </div>
      <p className="font-body text-small text-charcoal-muted">
        {payments.demo
          ? 'Online payments are pretend for now: orders are marked paid, but no money moves.'
          : payments.methods.length === 0
            ? 'The shop is closed for orders: no payment provider is connected yet.'
            : payments.byHand
              ? 'Shoppers pay your UPI ID, and you confirm each payment on the Orders page.'
              : 'Online payments go through your payment provider.'}{' '}
        How shoppers can pay is set on the server, not here.
      </p>
      <button type="submit" className="btn btn-primary self-start" disabled={saving}>
        Save settings
      </button>
    </form>
  );
}
