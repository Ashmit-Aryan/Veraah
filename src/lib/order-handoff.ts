/**
 * Hands an order's email to the "Cancel or report a problem" page in this tab. Not in the address:
 * addresses end up in logs.
 */
import { z } from 'zod';

const KEY = 'veraah:order-handoff:v1';
const handoffSchema = z.object({ orderNumber: z.string(), email: z.string() });

export function rememberOrder(orderNumber: string, email: string): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ orderNumber, email }));
  } catch {
    // Without storage the email is typed in.
  }
}

/** The email for this order, or '' when none was handed over. */
export function handedEmail(orderNumber: string): string {
  try {
    const saved = handoffSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? 'null'));
    return saved.success && saved.data.orderNumber === orderNumber ? saved.data.email : '';
  } catch {
    return '';
  }
}

/** Once the form has it, so nothing about the person stays behind on a shared device. */
export function forgetOrder(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
