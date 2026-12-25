import { getSettings, messageOf } from '@/lib/api';
import { buildReceiptHtml, receiptFileName } from '@/lib/receipt';
import type { Order } from '@/lib/schemas';
import { showToast } from '@/stores/ui';

/** Saves the order's receipt as a file, for the customer and for the admin. */
export async function downloadReceipt(order: Order) {
  let html: string;
  try {
    html = buildReceiptHtml(order, await getSettings());
  } catch (error) {
    showToast(messageOf(error), 'error');
    return;
  }
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = receiptFileName(order);
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
