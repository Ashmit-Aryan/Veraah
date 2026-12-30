/**
 * UPI by hand: the shopper pays the owner's own UPI ID on the order's private page and sends the UTR,
 * the payment's 12-digit number. That proves nothing: the order is paid once the owner has found the
 * money in the bank and says so in the admin.
 */
import { z } from 'zod';
import { formatINR } from '@/lib/format';
import { deliveryWindowLabel } from '@/lib/pricing';
import { utrSchema, type Order, type PayPage } from '@/lib/schemas';
import { one, run, tx, type Db } from './db.ts';
import { tellTeam } from './forms.ts';
import { fieldError, HttpError } from './http.ts';
import {
  orderById,
  orderIn,
  patchOrder,
  payDeadline,
  payLink,
  recordPayment,
  rowById,
  rowToPay,
  saveOrder,
  tellCustomer,
  type AdminOrder,
  type OrderRow,
} from './orders.ts';
import { paymentIdOf, type Payments } from './payments.ts';
import { getSettings } from './settings.ts';

function pageOf(row: OrderRow, showsBill: boolean, payments: Payments | null): PayPage {
  const { id, status, paymentStatus, total, utr, billToken } = orderIn(row);
  return {
    ...{ id, status, paymentStatus, total, utr },
    billToken: showsBill ? billToken : null,
    upi: payments && 'upi' in payments ? payments.upi : null,
    payBy: row.pay_by,
    refusedUtr: row.refused_utr,
  };
}

export function openPayment(db: Db, payments: Payments | null, input: unknown): PayPage {
  const { row, showsBill } = rowToPay(db, input);
  return pageOf(row, showsBill, payments);
}

/** The number of the other order this UTR was sent for, if any. */
const usedFor = (db: Db, utr: string, number: number) =>
  one<{ number: number }>(
    db,
    "SELECT number FROM orders WHERE json_extract(data, '$.utr') = ? AND number != ?",
    utr,
    number,
  )?.number;

/** Also for a cancelled order: the money may have been sent just too late. */
export function submitUtr(db: Db, payments: Payments | null, input: unknown): PayPage {
  const { utr } = z.object({ utr: utrSchema }).parse(input);
  return tx(db, () => {
    const { row, showsBill } = rowToPay(db, input);
    const order = orderIn(row);
    if (order.paymentStatus !== 'pending') return pageOf(row, showsBill, payments);
    if (usedFor(db, utr, row.number)) {
      throw fieldError(
        'utr',
        'This number was already sent for another order. Check it, or write to us',
      );
    }
    saveOrder(db, { ...order, utr });
    // A corrected number shows in the admin. One email per check, so nobody can flood the owner.
    if (!order.utr) {
      tellTeam(db, `Check the payment for ${order.id}`, [
        `${formatINR(order.total)}, UTR ${utr}. Look for both in your bank app. Never trust a screenshot, an SMS or a call.`,
        ...(order.status === 'cancelled'
          ? ['This order was already cancelled. If the money is there, send it back.']
          : []),
        'Then press “Payment received” or “Not received” here:',
        { link: `/admin/orders/?order=${order.id}` },
      ]);
    }
    return pageOf(rowById(db, order.id), showsBill, payments);
  });
}

const decisionSchema = z.discriminatedUnion('received', [
  z.object({ received: z.literal(true), utr: utrSchema }),
  z.object({ received: z.literal(false), utr: z.string() }),
]);

/** What the owner saw in the bank. `utr` is the number they looked for. */
export function decidePayment(db: Db, id: string, input: unknown, now = new Date()): AdminOrder {
  const { received, utr } = decisionSchema.parse(input);
  tx(db, () => {
    const row = rowById(db, id);
    const order = orderIn(row);
    if (order.paymentStatus !== 'pending') {
      throw new HttpError(409, `This order is already ${order.paymentStatus}.`);
    }
    if (received) {
      const other = usedFor(db, utr, row.number);
      if (other) throw fieldError('utr', `This number belongs to order VRH-${other}`);
      const etaLabel = order.status === 'new' ? etaFrom(db, row, now) : order.etaLabel;
      recordPayment(db, row, paymentIdOf(utr), { utr, etaLabel });
      return;
    }
    if (!order.utr || order.utr !== utr) {
      throw new HttpError(
        409,
        'The customer’s UTR has changed. Load the page again and look for it.',
      );
    }
    saveOrder(db, { ...order, utr: undefined });
    run(
      db,
      'UPDATE orders SET refused_utr = ?, pay_by = ? WHERE number = ?',
      utr,
      payDeadline(now),
      row.number,
    );
    tellCustomer(db, order, `We couldn’t find your payment for order ${id}`, [
      `We looked for ${formatINR(order.total)} with the UTR ${utr}, and it hasn’t reached us.`,
      'If the money left your account, please don’t pay again. Check the UTR, the 12-digit number of the payment in your UPI app, and send it to us once more here:',
      ...payLink(order),
      row.custom_request
        ? 'Or write to us on your private page, and we look for it together.'
        : 'Or reply to our email, and we look for it together.',
    ]);
  });
  return orderById(db, id);
}

/** The days to make it count from now: nothing is made before the money is there. */
function etaFrom(db: Db, { custom_request }: OrderRow, now: Date): Order['etaLabel'] {
  const { shipping } = getSettings(db);
  const days = one<{ making_days: number | null }>(
    db,
    'SELECT making_days FROM custom_requests WHERE id = ?',
    custom_request,
  )?.making_days;
  return deliveryWindowLabel(
    now,
    days ? { ...shipping, dispatchDays: { min: days, max: days } } : shipping,
  );
}

/* Never paid --------------------------------------------------------------------------------- */

/** Only orders to be paid by hand have a `pay_by`. With a UTR they wait for the owner instead. */
export async function cancelUnpaid(db: Db, now = new Date()): Promise<void> {
  for (;;) {
    const due = one<{ number: number }>(
      db,
      `SELECT number FROM orders WHERE pay_by < ? AND json_extract(data, '$.utr') IS NULL
         AND json_extract(data, '$.status') = 'new'
         AND json_extract(data, '$.paymentStatus') = 'pending'`,
      now.toISOString(),
    );
    if (!due) return;
    await patchOrder(db, null, `VRH-${due.number}`, { status: 'cancelled' });
  }
}

/** Now and every 15 minutes. Returns how to stop. */
export function startCancellingUnpaid(db: Db): () => void {
  const check = () => void cancelUnpaid(db).catch(console.error);
  check();
  const timer = setInterval(check, 15 * 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
