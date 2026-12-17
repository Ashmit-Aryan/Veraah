/**
 * Mock form services. Everything resolves asynchronously so a real backend can
 * replace these functions without changing island call sites.
 */
import { newsletterInputSchema, type NewsletterInput } from '@/lib/schemas';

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
