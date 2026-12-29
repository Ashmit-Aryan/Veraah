/**
 * Delhivery: which PIN codes it serves, booking a parcel, its label, the pickup, and where it is.
 * How it works:
 * https://one.delhivery.com/developer-portal/documents/b2c/. What it answers is explained by its MCP server
 * (https://mcp-client-integration.delhivery.com/mcp). An answer that isn't as expected is a failure,
 * never a guess.
 */
import { z } from 'zod';
import {
  estimateDeliveryForPin,
  type DeliveryEstimate,
  type ShippingSettings,
} from '@/lib/pricing';
import { formatDate } from '@/lib/format';
import type { Order } from '@/lib/schemas';
import { HttpError } from './http.ts';

export interface Courier {
  name: string;
  /** Books pretend parcels only. */
  test: boolean;
  /** Whether it delivers prepaid parcels there today. Throws when it doesn't answer. */
  serves(pin: string): Promise<boolean>;
  /**
   * Books a parcel and gives its tracking number: the one it has, when it was booked before. `contents`
   * is what the box holds, for the label.
   */
  book(order: Order, grams: number, contents: string): Promise<string>;
  /** Tells it that a booked parcel weighs something else. */
  reweigh(awb: string, grams: number): Promise<void>;
  /** Takes back a booking that hasn't been fetched. Also when it was taken back before. */
  cancel(awb: string): Promise<void>;
  /** Asks to have the parcels fetched. Says what was arranged. */
  pickup(parcels: number): Promise<string>;
  /** The address of the label to print. It works for a short time only. */
  label(awb: string): Promise<string>;
  /** The parcels (50 at most) that have left the shop, or are on their way back to it. */
  track(awbs: string[]): Promise<{ awb: string; state: 'left' | 'back' }[]>;
}

export interface DelhiveryAccount {
  token: string;
  /** The pickup location's name, exactly as in Delhivery One. */
  pickup: string;
  test: boolean;
}

const pinSchema = z.object({
  delivery_codes: z.array(
    z.object({
      postal_code: z.object({
        pin: z.coerce.string(),
        pre_paid: z.string(),
        remarks: z.string().nullish(), // "Embargo": closed for now
      }),
    }),
  ),
});

// A refused parcel comes back with status 200 too, so only "Success" with a number is a booking.
const bookedSchema = z.object({
  rmk: z.string().nullish(),
  packages: z
    .array(
      z.object({
        status: z.string().nullish(),
        waybill: z.coerce.string().nullish(),
        remarks: z.union([z.string(), z.array(z.string())]).nullish(),
      }),
    )
    .default([]),
});

const trackedSchema = z.object({
  ShipmentData: z.array(
    z.object({
      Shipment: z.object({
        AWB: z.union([z.string(), z.number()]).transform(String),
        ReferenceNo: z.union([z.string(), z.number()]).transform(String).nullish(),
        Status: z.object({
          Status: z.string(),
          StatusType: z.string(),
          StatusCode: z.string().nullish(),
        }),
      }),
    }),
  ),
});

const labelSchema = z.object({
  packages: z.tuple([z.object({ pdf_download_link: z.url({ protocol: /^https$/ }) })], z.unknown()),
});

/** Delhivery's "Dispatched" is "out for delivery". Before the pickup it says Manifested or Not Picked. */
function stateOf({ Status, StatusType }: { Status: string; StatusType: string }) {
  if (StatusType === 'RT' || Status === 'RTO') return 'back';
  if (StatusType === 'DL' && Status === 'Delivered') return 'left';
  return StatusType === 'UD' && ['In Transit', 'Pending', 'Dispatched'].includes(Status)
    ? 'left'
    : null;
}

/** Today when it is still morning in India, or else the next day. Never on a Sunday. */
export function nextPickup(now: Date): string {
  const india = new Date(now.getTime() + 5.5 * 3_600_000); // read as UTC; India has no summer time
  if (india.getUTCHours() >= 12) india.setUTCDate(india.getUTCDate() + 1);
  if (india.getUTCDay() === 0) india.setUTCDate(india.getUTCDate() + 1);
  return india.toISOString().slice(0, 10);
}

/** "Seller cancelled the order": its status stays Manifested or Not Picked. */
const CANCELLED = 'DTUP-210';
const BY_HAND =
  'Wait 10 minutes, then press “Book the parcel”: if Delhivery has the parcel, the shop finds its number. If that doesn’t work, look in Delhivery One. If it is there, type its tracking number here, print the label and ask for the pickup there, and press “Mark as shipped” once it was fetched.';

export function delhivery({ token, pickup, test }: DelhiveryAccount): Courier {
  const base = test ? 'https://staging-express.delhivery.com' : 'https://track.delhivery.com';
  const send = async (path: string, seconds: number, body?: URLSearchParams | string) => {
    const response = await fetch(`${base}${path}`, {
      method: body ? 'POST' : 'GET',
      body,
      headers: {
        Authorization: `Token ${token}`,
        Accept: 'application/json',
        ...(typeof body === 'string' && { 'Content-Type': 'application/json' }),
      },
      signal: AbortSignal.timeout(seconds * 1000),
    });
    if (response.status === 401 || response.status === 403) {
      throw new HttpError(
        502,
        'Delhivery refused the key. Check DELHIVERY_TOKEN in backend/.env. If it is right, try again in a minute.',
      );
    }
    return response;
  };
  const ask = async (path: string, seconds: number, body?: URLSearchParams) => {
    const response = await send(path, seconds, body);
    if (!response.ok) throw new Error(`Delhivery answered ${response.status}`);
    return response.json() as Promise<unknown>;
  };
  const tracked = async (query: string) =>
    trackedSchema
      .parse(await ask(`/api/v1/packages/json/?${query}`, 10))
      .ShipmentData.map(({ Shipment }) => Shipment);
  /** Changes a booked parcel. An unclear answer is a failure, so it is tried again. */
  const edit = async (awb: string, change: Record<string, string | number>, failed: string) => {
    let text;
    try {
      const response = await send('/api/p/edit', 20, JSON.stringify({ waybill: awb, ...change }));
      text = await response.text();
      if (response.status >= 500) throw new Error(`Delhivery answered ${response.status}`);
      if (response.ok && /"?status"?\s*[:>]\s*"?(true|success)\b/i.test(text)) return;
    } catch (error) {
      if (error instanceof HttpError) throw error;
      console.error('Changing a parcel with Delhivery failed:', error);
      throw new HttpError(502, 'Delhivery didn’t answer.');
    }
    throw new HttpError(409, `${failed}: ${text.slice(0, 300) || 'no reason given'}`);
  };
  /** The number an order was booked with before, when there is exactly one. */
  const bookedBefore = async (orderId: string) => {
    try {
      const found = (await tracked(`waybill=&ref_ids=${orderId}`)).filter(
        ({ ReferenceNo, Status }) => ReferenceNo === orderId && Status.StatusCode !== CANCELLED,
      );
      return found.length === 1 ? found[0]!.AWB : null;
    } catch (error) {
      console.error('Looking up a parcel with Delhivery failed:', error);
      return null;
    }
  };

  return {
    name: 'Delhivery',
    test,
    async serves(pin) {
      const answer = pinSchema.parse(await ask(`/c/api/pin-codes/json/?filter_codes=${pin}`, 4));
      const found = answer.delivery_codes.find((code) => code.postal_code.pin === pin)?.postal_code;
      return found?.pre_paid === 'Y' && !found.remarks?.trim();
    },
    async book(order, grams, contents) {
      const { street, city, state, pin, phone } = order.shippingAddress;
      const shipment = {
        order: order.id,
        name: order.customer.name,
        add: street,
        city,
        state,
        pin,
        country: 'India',
        phone,
        payment_mode: 'Prepaid',
        total_amount: String(order.total),
        products_desc: `Press-on nails, nail glue and nail tools: ${contents}`,
        quantity: String(
          order.items.reduce((sum, { kind, qty }) => sum + (kind === 'gift-card' ? 0 : qty), 0),
        ),
        weight: String(grams),
        shipping_mode: 'Surface', // by road: every box has nail glue in it, which planes may refuse
      };
      const data = JSON.stringify({ shipments: [shipment], pickup_location: { name: pickup } });
      let answer;
      try {
        const body = new URLSearchParams({ format: 'json', data });
        answer = bookedSchema.parse(await ask('/api/cmu/create.json', 20, body));
      } catch (error) {
        if (error instanceof HttpError) throw error;
        console.error('Booking with Delhivery failed:', error);
        const awb = await bookedBefore(order.id);
        if (awb) return awb;
        throw new HttpError(502, `Delhivery didn’t give a clear answer. ${BY_HAND}`);
      }
      const [parcel] = answer.packages;
      if (parcel?.status === 'Success' && parcel.waybill) return parcel.waybill;

      const reason = [parcel?.remarks ?? []].flat().join(' ') || answer.rmk || 'no reason given';
      if (!/duplicate order/i.test(reason)) {
        throw new HttpError(409, `Delhivery didn’t book it: ${reason}`);
      }
      const awb = await bookedBefore(order.id);
      if (awb) return awb;
      throw new HttpError(409, `${order.id} is already booked. ${BY_HAND}`);
    },
    reweigh: (awb, grams) => edit(awb, { gm: grams }, 'Delhivery kept the old weight'),
    async cancel(awb) {
      try {
        await edit(awb, { cancellation: 'true' }, 'Delhivery didn’t cancel it');
      } catch (error) {
        // The answer to an earlier try may have been lost on the way.
        const before = await tracked(`waybill=${encodeURIComponent(awb)}`).catch(() => []);
        if (!before.some(({ Status }) => Status.StatusCode === CANCELLED)) throw error;
      }
    },
    async pickup(parcels) {
      const day = nextPickup(new Date());
      let text;
      try {
        const response = await send(
          '/fm/request/new/',
          20,
          JSON.stringify({
            pickup_time: '14:00:00',
            pickup_date: day,
            pickup_location: pickup,
            expected_package_count: parcels,
          }),
        );
        text = await response.text();
        if (response.ok && /"pickup_id"\s*:\s*"?(?!null|false|0\b)\w/.test(text)) {
          return `Pickup asked for ${formatDate(day)}.`;
        }
      } catch (error) {
        if (error instanceof HttpError) throw error;
        console.error('Asking Delhivery for a pickup failed:', error);
        throw new HttpError(502, 'Delhivery didn’t answer.');
      }
      // One request fetches everything that is ready, and there is only one at a time.
      if (/already exist/i.test(text)) return 'Delhivery already has a pickup planned.';
      if (/on auto pickup/i.test(text)) return 'Delhivery comes by itself: auto pickup is on.';
      throw new HttpError(409, `Delhivery said: ${text.slice(0, 300) || 'nothing'}`);
    },
    async label(awb) {
      try {
        // Its slowest answers take a minute.
        const path = `/api/p/packing_slip?wbns=${encodeURIComponent(awb)}&pdf=true&pdf_size=A4`;
        return labelSchema.parse(await ask(path, 75)).packages[0].pdf_download_link;
      } catch (error) {
        if (error instanceof HttpError) throw error;
        console.error('Getting a label from Delhivery failed:', error);
        throw new HttpError(
          502,
          'Delhivery didn’t give the label. Try again, or print it in Delhivery One.',
        );
      }
    },
    async track(awbs) {
      return (await tracked(`waybill=${awbs.map(encodeURIComponent).join(',')}`)).flatMap(
        ({ AWB, Status }) => {
          const state = stateOf(Status);
          return state ? [{ awb: AWB, state }] : [];
        },
      );
    },
  };
}

/** What the shopper is told about a PIN code. Without a courier, or an answer from it, the shop guesses. */
export async function deliveryTo(
  pin: string,
  shipping: ShippingSettings,
  courier: Courier | null,
): Promise<DeliveryEstimate> {
  if (!courier || !/^\d{6}$/.test(pin)) return estimateDeliveryForPin(pin, shipping);
  try {
    return estimateDeliveryForPin(pin, shipping, await courier.serves(pin));
  } catch (error) {
    console.error('Checking a PIN code failed, so the shop guessed:', error);
    return estimateDeliveryForPin(pin, shipping);
  }
}
