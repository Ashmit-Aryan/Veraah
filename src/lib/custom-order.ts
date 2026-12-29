/** Custom orders: the request form's checks, and how far one is. */
import { ORDER_STATUS_LABELS } from '@/lib/account';
import { CUSTOM_STATUS_LABELS } from '@/lib/admin';
import { formatINR, toIsoDate } from '@/lib/format';
import { toNationalMobile } from '@/lib/india';
import { customOrderInputSchema, type CustomOrder, type CustomOrderInput } from '@/lib/schemas';

export type CustomOrderField = keyof CustomOrderInput;
export type CustomOrderForm = Record<CustomOrderField, string>;
export type CustomOrderErrors = Partial<Record<CustomOrderField, string>>;

/** Form values → validated input, with India's date for "not in the past". */
export function parseCustomOrder(
  form: CustomOrderForm,
  now = new Date(),
): { ok: true; data: CustomOrderInput } | { ok: false; errors: CustomOrderErrors } {
  const errors: CustomOrderErrors = {};
  const parsed = customOrderInputSchema.safeParse({
    ...form,
    budget: Number(form.budget),
    // Empty optional fields arrive as '' from the inputs.
    eventDate: form.eventDate || undefined,
    whatsapp: form.whatsapp.trim() ? toNationalMobile(form.whatsapp) : undefined,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues)
      errors[issue.path[0] as CustomOrderField] ??= issue.message;
  }
  if (!errors.eventDate && form.eventDate && form.eventDate < toIsoDate(now)) {
    errors.eventDate = 'Choose today or a later date';
  }
  if (Object.keys(errors).length > 0 || !parsed.success) return { ok: false, errors };
  return { ok: true, data: parsed.data };
}

/** "Up to ₹2,500", or the words of a request from before the price slider. */
export const budgetLabel = (budget: CustomOrder['budget']): string =>
  typeof budget === 'number' ? `Up to ${formatINR(budget)}` : budget;

/** How many photos can go along with a request. More can follow on its page. */
export const MAX_REQUEST_PHOTOS = 5;

interface Progress {
  status: CustomOrder['status'];
  order?: Pick<NonNullable<CustomOrder['order']>, 'status' | 'paymentStatus' | 'utr'>;
}

/** How far it is, in a word or two, for the admin. */
export function customLabel({ status, order }: Progress): string {
  if (!order) return CUSTOM_STATUS_LABELS[status];
  if (order.paymentStatus === 'pending') {
    return order.utr ? 'Check the payment' : 'Payment not confirmed';
  }
  return order.status === 'new' ? 'Paid' : ORDER_STATUS_LABELS[order.status];
}

/** The steps the customer sees. None once it was declined, cancelled or refunded. */
export function customSteps({ status, order }: Progress) {
  if (status === 'declined' || order?.status === 'cancelled' || order?.status === 'refunded') {
    return [];
  }
  const paid = order?.paymentStatus === 'paid';
  const reached = (...of: string[]) => paid && of.includes(order.status);
  return [
    { step: 'sent', label: 'Sent', done: true },
    { step: 'accepted', label: 'Accepted', done: status !== 'new' },
    { step: 'paid', label: 'Paid', done: paid },
    {
      step: 'made',
      label: 'Being made',
      done: reached('packed', 'shipped', 'delivered'),
      now: reached('new'),
    },
    { step: 'dispatched', label: 'Dispatched', done: reached('shipped', 'delivered') },
    { step: 'delivered', label: 'Delivered', done: reached('delivered') },
  ];
}
