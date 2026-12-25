/**
 * A downloadable receipt for an order, as a small standalone HTML file. It is a receipt, not a tax
 * invoice (no tax breakup); add that before calling it one. Names and addresses are
 * typed by shoppers, so every value is escaped before it goes into the markup.
 */
import { paymentText } from '@/lib/account';
import { formatDate, formatINR } from '@/lib/format';
import type { Order, Settings } from '@/lib/schemas';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function receiptFileName(order: Order): string {
  return `Veraah-receipt-${order.id}.html`;
}

/** The seller's name, address and email are on it because India's consumer rules of 2020 (rule 5) ask for them. */
export function buildReceiptHtml(
  order: Order,
  { seller, contact }: Pick<Settings, 'seller' | 'contact'>,
): string {
  const e = escapeHtml;
  const a = order.shippingAddress;
  const rows = order.items
    .map(
      (item) =>
        `<tr><td>${e(item.name)}${item.optionsLabel ? `<br><small>${e(item.optionsLabel)}</small>` : ''}</td><td class="n">${item.qty}</td><td class="n">${e(formatINR(item.unitPrice))}</td><td class="n">${e(formatINR(item.unitPrice * item.qty))}</td></tr>`,
    )
    .join('');
  const line = (label: string, amount: number) =>
    amount > 0
      ? `<tr><td colspan="3">${e(label)}</td><td class="n">${e(formatINR(amount))}</td></tr>`
      : '';

  return `<!doctype html>
<html lang="en-IN">
<head>
<meta charset="utf-8">
<title>Receipt (cash memo) for order ${e(order.id)}</title>
<style>
body{font-family:Georgia,serif;max-width:42rem;margin:2rem auto;padding:0 1rem}
h1{font-weight:500}table{width:100%;border-collapse:collapse;margin-top:1rem}
td,th{padding:.4rem 0;border-bottom:1px solid color-mix(in srgb,currentColor 20%,transparent);text-align:left}.n{text-align:right}
small{color:GrayText}
</style>
</head>
<body>
<h1>Veraah</h1>
<p><strong>Receipt (cash memo) for order ${e(order.id)}</strong><br>
${e(formatDate(order.createdAt))}<br>
${e(order.paymentLabel)} · ${paymentText(order)}</p>
<p><strong>Sold by</strong><br>
${[seller.name || 'Veraah', seller.address, seller.phone, contact.supportEmail].filter(Boolean).map(e).join('<br>')}</p>
<p><strong>Delivery address</strong><br>
${e(a.firstName)} ${e(a.lastName)}<br>${e(a.street)}<br>${e(a.city)}, ${e(a.state)} ${e(a.pin)}</p>
<table>
<thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Price</th><th class="n">Amount</th></tr></thead>
<tbody>${rows}</tbody>
<tfoot>
${line('Subtotal', order.subtotal)}
${order.discount > 0 ? `<tr><td colspan="3">Discount${order.promoCode ? ` (${e(order.promoCode)})` : ''}</td><td class="n">−${e(formatINR(order.discount))}</td></tr>` : ''}
${line('Shipping', order.shipping)}
<tr><th colspan="3">Total</th><th class="n">${e(formatINR(order.total))}</th></tr>
</tfoot>
</table>
</body>
</html>
`;
}
