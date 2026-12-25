/**
 * An order's parcel: booked with the courier once the order is packed, its label and pickup, and
 * marking the order as shipped when the courier has fetched it. What goes wrong is kept with the
 * order, for the team to see.
 */
import { z } from 'zod';
import { PARCEL_GRAMS } from '@/lib/admin';
import { all, one, run, tx, type Db } from './db.ts';
import type { Courier } from './delivery.ts';
import { HttpError } from './http.ts';
import {
  numberOf,
  orderById,
  orderIn,
  patchOrder,
  rowById,
  saveOrder,
  type AdminOrder,
  type OrderRow,
} from './orders.ts';
import { isDemoPayment, type Payments } from './payments.ts';

const parcelSchema = z.object({
  grams: z
    .number('Weigh the packed box first')
    .int('Use whole grams')
    .min(1, 'Weigh the packed box first')
    .max(20_000, 'That is more than 20 kg')
    .default(PARCEL_GRAMS),
});

const PRETEND = 'This order was paid with pretend money, so no real parcel is booked.';
const NO_PICKUP = 'The parcel is booked, but not the pickup.';
const UNSEEN =
  'The shop can’t see where this parcel is. Look in Delhivery One, and press “Mark as shipped” once it was fetched.';

/** Orders the courier is answering about, so a second click does nothing. */
const busy = new Set<string>();

function connected(courier: Courier | undefined): Courier {
  if (!courier) throw new HttpError(503, 'No courier is connected yet.');
  return courier;
}

function whyNotBook(row: OrderRow, courier: Courier): string | null {
  const order = orderIn(row);
  if (row.refunding) return 'A refund for this order is under way.';
  if (order.status === 'new') return 'Mark this order as packed first.';
  if (order.status !== 'packed') return `This order is already ${order.status}.`;
  if (order.paymentStatus !== 'paid') return 'This order isn’t paid.';
  if (order.tracking) return 'This order already has a tracking number.';
  if (order.items.every((item) => item.kind === 'gift-card')) return 'Gift cards go by email.';
  if (row.custom_request) return 'Send a custom order yourself, and type its tracking number.';
  // Made-up orders (`npm run task demo`) have no payment at all.
  if (!courier.test && (!row.payment_id || isDemoPayment(row.payment_id))) {
    return PRETEND;
  }
  if (busy.has(order.id)) return 'This parcel is being booked. Please wait a moment.';
  return null;
}

/** The admin's changes. Packing an order also books its parcel, when the shop can. */
export async function changeOrder(
  db: Db,
  { payments, courier }: { payments: Payments | null; courier: Courier | undefined },
  id: string,
  input: unknown,
): Promise<AdminOrder> {
  const { grams } = parcelSchema.parse(input);
  const before = orderById(db, id).status;
  const order = await patchOrder(db, payments, id, input);
  if (!courier || order.status !== 'packed' || before === 'packed') return order;
  const problem = whyNotBook(rowById(db, id), courier);
  if (!problem) return book(db, courier, id, grams);
  // The other reasons are plain to see on the order.
  if (problem === PRETEND) saveProblem(db, id, problem);
  return orderById(db, id);
}

/** Tries again after a failed booking. */
export async function bookParcel(
  db: Db,
  courier: Courier | undefined,
  id: string,
  input: unknown,
): Promise<AdminOrder> {
  const { grams } = parcelSchema.parse(input);
  const problem = whyNotBook(rowById(db, id), connected(courier));
  if (problem) throw new HttpError(409, problem);
  return book(db, connected(courier), id, grams);
}

/** The order afterwards: with its tracking number, or with what went wrong. */
async function book(db: Db, courier: Courier, id: string, grams: number): Promise<AdminOrder> {
  busy.add(id);
  try {
    let awb;
    try {
      awb = await courier.book(orderById(db, id), grams);
    } catch (error) {
      saveProblem(db, id, messageIn(error));
      return orderById(db, id);
    }
    // Read again, and saved whatever changed meanwhile: the parcel exists now.
    const { status } = tx(db, () => {
      const order = orderIn(rowById(db, id));
      saveOrder(db, { ...order, tracking: { courier: courier.name, awb } });
      run(
        db,
        'UPDATE orders SET booked_awb = ?, parcel_problem = NULL WHERE number = ?',
        awb,
        numberOf(id),
      );
      return order;
    });
    if (status === 'packed') await arrangePickup(db, courier, id);
    else {
      saveProblem(
        db,
        id,
        `This order was ${status} while its parcel was being booked. Check the parcel in ${courier.name} One.`,
      );
    }
    return orderById(db, id);
  } finally {
    busy.delete(id);
  }
}

const WAITING = "booked_awb IS NOT NULL AND json_extract(data, '$.status') = 'packed'";

/** One pickup is for every parcel that is waiting. */
async function arrangePickup(db: Db, courier: Courier, id: string): Promise<void> {
  try {
    const { parcels } = one<{ parcels: number }>(
      db,
      `SELECT count(*) AS parcels FROM orders WHERE ${WAITING}`,
    )!;
    const arranged = await courier.pickup(parcels);
    run(
      db,
      `UPDATE orders SET pickup = ?,
         parcel_problem = iif(instr(parcel_problem, ?) = 1, NULL, parcel_problem) WHERE ${WAITING}`,
      arranged,
      NO_PICKUP,
    );
  } catch (error) {
    saveProblem(db, id, `${NO_PICKUP} ${messageIn(error)}`);
  }
}

export async function askPickup(
  db: Db,
  courier: Courier | undefined,
  id: string,
): Promise<AdminOrder> {
  const { parcel, status } = orderById(db, id);
  if (!parcel.booked || status !== 'packed' || busy.has(id)) {
    throw new HttpError(409, 'There is no booked parcel waiting for a pickup.');
  }
  busy.add(id);
  try {
    await arrangePickup(db, connected(courier), id);
    return orderById(db, id);
  } finally {
    busy.delete(id);
  }
}

export async function parcelLabel(
  db: Db,
  courier: Courier | undefined,
  id: string,
): Promise<{ url: string }> {
  const { parcel, tracking } = orderById(db, id);
  if (!parcel.booked) throw new HttpError(409, 'The shop didn’t book this parcel.');
  return { url: await connected(courier).label(tracking!.awb) };
}

const saveProblem = (db: Db, id: string, problem: string | null) =>
  run(db, 'UPDATE orders SET parcel_problem = ? WHERE number = ?', problem, numberOf(id));

function messageIn(error: unknown): string {
  if (error instanceof HttpError) return error.message;
  console.error(error);
  return 'Something went wrong. Look for this order in Delhivery One before you try again.';
}

/* Has it left? ------------------------------------------------------------------------------- */

/**
 * Marks what the courier has fetched as shipped, which emails the customer. Delhivery doesn't know a
 * new parcel for the first 5 to 10 minutes, so those wait for the next time.
 */
export async function checkParcels(db: Db, courier: Courier, now = new Date()): Promise<void> {
  const justPacked = new Date(now.getTime() - 30 * 60_000).toISOString();
  const waiting = all<OrderRow>(db, `SELECT * FROM orders WHERE ${WAITING}`)
    .map(orderIn)
    .filter((order) => orderById(db, order.id).parcel.booked)
    .filter(
      ({ timeline }) =>
        (timeline.find(({ step }) => step === 'packed')?.timestamp ?? '') < justPacked,
    );
  for (let i = 0; i < waiting.length; i += 50) {
    const orders = new Map(waiting.slice(i, i + 50).map((o) => [o.tracking!.awb, o.id]));
    const batch = [...orders.values()].map((id) => orderById(db, id));
    try {
      const found = await courier.track([...orders.keys()]);
      for (const { id, parcel } of batch) if (parcel.problem === UNSEEN) saveProblem(db, id, null);
      for (const { awb, state } of found) {
        const id = orders.get(awb);
        // It may have been changed while the courier was answering.
        if (!id || orderById(db, id).status !== 'packed') continue;
        if (state === 'left') await patchOrder(db, null, id, { status: 'shipped' });
        else {
          saveProblem(
            db,
            id,
            `${courier.name} is sending this parcel back. Look in ${courier.name} One.`,
          );
        }
      }
    } catch (error) {
      console.error('Asking where the parcels are failed; trying again in half an hour.', error);
      for (const { status, id, parcel } of batch.map(({ id }) => orderById(db, id))) {
        if (status === 'packed' && !parcel.problem) saveProblem(db, id, UNSEEN);
      }
    }
  }
}

/** Now and every half hour. Returns how to stop. */
export function startCheckingParcels(db: Db, courier: Courier): () => void {
  const check = () => void checkParcels(db, courier).catch(console.error);
  check();
  const timer = setInterval(check, 30 * 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
