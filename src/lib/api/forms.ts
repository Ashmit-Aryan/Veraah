/**
 * Mock form services. Everything resolves asynchronously so a real backend can
 * replace these functions without changing island call sites.
 */
import {
  contactInputSchema,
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
