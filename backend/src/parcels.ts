/**
 * An order's parcel. It is booked with the courier once the order is paid, so its label is ready. Once
 * the owner has packed it, the courier is asked to fetch it, and when it has left, the order is marked
 * as shipped. An order that ends before that has its parcel cancelled. What goes wrong is kept with the
 * order, for the team to see, and tried again every half hour unless the courier refused it.
 */
import { z } from 'zod';
import { PARCEL_GRAMS } from '@/lib/admin';
import type { CartItem } from '@/lib/schemas';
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
const AGAIN = 'The shop tries again by itself every half hour.';
const UNSEEN =
  'The shop can’t see where this parcel is. Look in Delhivery One, and press “Mark as shipped” once it was fetched.';

/** Orders the courier is answering about, so a second click does nothing. */
const busy = new Set<string>();

function connected(courier: Courier | undefined): Courier {
  if (!courier) throw new HttpError(503, 'No courier is connected yet.');
  return courier;
}

/** It hasn't left the shop yet. */
const isHere = ({ status }: Pick<AdminOrder, 'status'>) => status === 'new' || status === 'packed';

function whyNotBook(row: OrderRow, courier: Courier): string | null {
  const order = orderIn(row);
  if (row.refunding) return 'A refund for this order is under way.';
  if (!isHere(order)) return `This order is already ${order.status}.`;
  if (order.paymentStatus !== 'paid') return 'This order isn’t paid.';
  if (order.tracking) return 'This order already has a tracking number.';
  if (row.booked_awb) return 'Its first parcel isn’t cancelled yet.';
  if (order.items.every((item) => item.kind === 'gift-card')) return 'Gift cards go by email.';
  // Made-up orders (`npm run task demo`) have no payment at all.
  if (!courier.test && (!row.payment_id || isDemoPayment(row.payment_id))) {
    return PRETEND;
  }
  if (busy.has(order.id)) return 'This parcel is being booked. Please wait a moment.';
  return null;
}

/** "VRH-VO-AMM × 2, CUS-1003": every SKU in the box. */
function contentsOf(db: Db, items: CartItem[]): string {
  const count = new Map<string, number>();
  const add = (sku: string, qty: number) => count.set(sku, (count.get(sku) ?? 0) + qty);
  // The bag's own SKU comes from the browser, so it is looked up.
  const skuOf = (variantId: string) =>
    one<{ sku: string }>(db, 'SELECT sku FROM variants WHERE id = ?', variantId)?.sku;
  for (const { kind, name, variantId = '', bundleItems = [], optionsLabel, qty } of items) {
    if (kind === 'variant') add(skuOf(variantId) ?? name, qty);
    if (kind === 'bundle') for (const id of bundleItems) add(skuOf(id) ?? name, qty);
    if (kind === 'custom') add(optionsLabel ?? name, qty);
  }
  return [...count].map(([sku, qty]) => (qty > 1 ? `${sku} × ${qty}` : sku)).join(', ');
}

/** The admin's changes. Packing an order also asks for the pickup, and ending it cancels its parcel. */
export async function changeOrder(
  db: Db,
  { payments, courier }: { payments: Payments | null; courier: Courier | undefined },
  id: string,
  input: unknown,
): Promise<AdminOrder> {
  const { grams } = parcelSchema.parse(input);
  const before = orderById(db, id).status;
  const order = await patchOrder(db, payments, id, input);
  if (!courier) return order;
  await cancelParcel(db, courier, id);
  if (order.status !== 'packed' || before === 'packed') return orderById(db, id);

  if (order.parcel.booked) return fetchPacked(db, courier, id, grams);
  const problem = whyNotBook(rowById(db, id), courier);
  if (!problem) return book(db, courier, id, grams);
  // The other reasons are plain to see on the order.
  if (problem === PRETEND) saveProblem(db, id, problem);
  return orderById(db, id);
}

async function fetchPacked(db: Db, courier: Courier, id: string, grams: number) {
  let problem = '';
  try {
    if (grams !== PARCEL_GRAMS) await courier.reweigh(rowById(db, id).booked_awb!, grams);
  } catch (error) {
    // The courier weighs every parcel itself, so it can still go.
    problem = messageIn(error);
  }
  await arrangePickup(db, courier, id);
  const { parcel } = orderById(db, id);
  if (problem) saveProblem(db, id, [parcel.problem, problem].filter(Boolean).join(' '));
  return orderById(db, id);
}

/**
 * Books the parcel of every paid order that has none, or only of this one. What the courier refused
 * waits for the owner; what it didn't answer is tried again.
 */
export async function bookPaid(db: Db, courier: Courier | undefined, id?: string): Promise<void> {
  if (!courier) return;
  const due = all<OrderRow>(
    db,
    `SELECT * FROM orders WHERE booked_awb IS NULL
       AND json_extract(data, '$.status') IN ('new', 'packed')
       AND json_extract(data, '$.paymentStatus') = 'paid'
       AND (parcel_problem IS NULL OR instr(parcel_problem, ?)) ORDER BY number`,
    AGAIN,
  ).map((row) => `VRH-${row.number}`);
  for (const order of due) {
    if (id !== undefined && order !== id) continue;
    // Read again: it may have been cancelled while the courier answered about the one before.
    if (!whyNotBook(rowById(db, order), courier)) await book(db, courier, order, PARCEL_GRAMS);
  }
}

/** Books it now, for example after a refusal. */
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
    const order = orderById(db, id);
    let awb;
    try {
      awb = await courier.book(order, grams, contentsOf(db, order.items));
    } catch (error) {
      saveProblem(db, id, problemIn(error));
      return orderById(db, id);
    }
    // Read again, and saved whatever changed meanwhile: the parcel exists now.
    const now = tx(db, () => {
      const current = orderIn(rowById(db, id));
      const wanted = isHere(current) && !current.tracking;
      if (wanted) saveOrder(db, { ...current, tracking: { courier: courier.name, awb } });
      run(
        db,
        'UPDATE orders SET booked_awb = ?, parcel_cancel = ?, parcel_problem = NULL WHERE number = ?',
        awb,
        Number(!wanted),
        numberOf(id),
      );
      return { ...current, wanted };
    });
    if (!now.wanted) await cancelParcel(db, courier, id);
    else if (now.status === 'packed') await arrangePickup(db, courier, id);
    return orderById(db, id);
  } finally {
    busy.delete(id);
  }
}

/** Does nothing unless the order says that its parcel isn't sent after all (patchOrder). */
async function cancelParcel(db: Db, courier: Courier, id: string): Promise<void> {
  const { parcel_cancel: due, booked_awb: awb } = rowById(db, id);
  if (!due || !awb) return;
  try {
    await courier.cancel(awb);
  } catch (error) {
    saveProblem(db, id, `Its parcel ${awb} isn’t cancelled. ${problemIn(error)}`);
    return;
  }
  tx(db, () => {
    const order = orderIn(rowById(db, id));
    if (order.tracking?.awb === awb) saveOrder(db, { ...order, tracking: undefined });
    run(
      db,
      `UPDATE orders SET booked_awb = NULL, pickup = NULL, parcel_cancel = 0, parcel_problem = NULL
       WHERE number = ?`,
      numberOf(id),
    );
  });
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
    saveProblem(db, id, `${NO_PICKUP} ${messageIn(error)} ${AGAIN}`);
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
  return 'Something went wrong. Look for this order in Delhivery One.';
}

/** With whether the shop tries again: not what the courier refused, because that needs the owner. */
const problemIn = (error: unknown) =>
  error instanceof HttpError && error.status === 409
    ? error.message
    : `${messageIn(error)} ${AGAIN}`;

/** What the courier didn't answer the last time, or the server had no time for before it stopped. */
export async function tryAgain(db: Db, courier: Courier): Promise<void> {
  const again = (which: string) =>
    all<{ number: number }>(
      db,
      `SELECT number FROM orders WHERE ${which} AND (parcel_problem IS NULL OR instr(parcel_problem, ?))`,
      AGAIN,
    ).map(({ number }) => `VRH-${number}`);
  for (const id of again('parcel_cancel = 1')) await cancelParcel(db, courier, id);
  await bookPaid(db, courier);
  // One request is for all of them.
  const [first] = again(`${WAITING} AND pickup IS NULL`);
  if (first) await arrangePickup(db, courier, first);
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
  const check = () =>
    void tryAgain(db, courier)
      .catch(console.error)
      .then(() => checkParcels(db, courier))
      .catch(console.error);
  check();
  const timer = setInterval(check, 30 * 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
