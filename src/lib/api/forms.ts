/**
 * Mock form services. Everything resolves asynchronously so a real backend can
 * replace these functions without changing island call sites.
 */
import { storeConfig } from '@/lib/config';
import {
  contactInputSchema,
  customOrderInputSchema,
  returnRequestInputSchema,
  type CustomOrderInput,
  type ReturnRequestInput,
  newsletterInputSchema,
  notifyMeInputSchema,
  type ContactInput,
  type NewsletterInput,
  type NotifyMeInput,
} from '@/lib/schemas';

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface NewsletterResult {
  ok: true;
  message: string;
}

export async function subscribeNewsletter(input: NewsletterInput): Promise<NewsletterResult> {
  const parsed = newsletterInputSchema.parse(input);
  await wait(400);
  return {
    ok: true,
    message: `You're on the list — a little letter from the atelier is on its way to ${parsed.email}.`,
  };
}

export async function notifyMe(input: NotifyMeInput): Promise<{ ok: true; message: string }> {
  const parsed = notifyMeInputSchema.parse(input);
  await wait(400);
  return { ok: true, message: `We'll email ${parsed.email} as soon as this set is back in stock.` };
}

export interface ContactResult {
  ok: true;
  message: string;
}

/** Mock contact form: nothing is sent or stored. */
export async function submitContactForm(input: ContactInput): Promise<ContactResult> {
  const parsed = contactInputSchema.parse(input);
  await wait(600);
  return {
    ok: true,
    message: `Thank you, ${parsed.name.split(' ')[0]}. We will reply to ${parsed.email} soon.`,
  };
}

/** "CUS-1A2B3C", "RET-…": getRandomValues works on plain http too (a phone on the local network); randomUUID doesn't. */
function makeReference(prefix: string): string {
  const [n] = crypto.getRandomValues(new Uint32Array(1));
  return `${prefix}-${n!.toString(36).toUpperCase()}`;
}

/** Mock return request: nothing is sent or stored; the reference is for the confirmation. */
export async function submitReturnRequest(
  input: ReturnRequestInput,
): Promise<{ ok: true; reference: string; message: string }> {
  const parsed = returnRequestInputSchema.parse(input);
  await wait(600);
  return {
    ok: true,
    reference: makeReference(storeConfig.order.returnPrefix),
    message: `We will check order ${parsed.orderNumber.replace(/^#/, '').toUpperCase()} and write to ${parsed.email}. Once we approve the request, we schedule a pickup within ${storeConfig.policies.returns.pickupWindowHours} hours.`,
  };
}

/** Mock custom order request: nothing is sent or stored; the reference is for the confirmation. */
export async function submitCustomOrder(
  input: CustomOrderInput,
): Promise<{ ok: true; reference: string; message: string }> {
  const parsed = customOrderInputSchema.parse(input);
  await wait(600);
  return {
    ok: true,
    reference: makeReference(storeConfig.order.customRequestPrefix),
    message: `We will write to ${parsed.email} about your set. Reply to that email with photos of your nails or the looks you love.`,
  };
}
