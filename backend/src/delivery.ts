/**
 * Delhivery: which PIN codes it serves, and booking a parcel. Labels, pickups and cancelling a parcel
 * are done in Delhivery One. How it works: https://one.delhivery.com/developer-portal/documents
 */
import { z } from 'zod';
import {
  estimateDeliveryForPin,
  type DeliveryEstimate,
  type ShippingSettings,
} from '@/lib/pricing';
import type { Order } from '@/lib/schemas';
import { HttpError } from './http.ts';

export interface Courier {
  name: string;
  /** Books pretend parcels only. */
  test: boolean;
  /** Whether it delivers prepaid parcels there today. Throws when it doesn't answer. */
  serves(pin: string): Promise<boolean>;
  /** Books a pickup-ready parcel and gives its tracking number. */
  book(order: Order, grams: number): Promise<string>;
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

export function delhivery({ token, pickup, test }: DelhiveryAccount): Courier {
  const base = test ? 'https://staging-express.delhivery.com' : 'https://track.delhivery.com';
  const ask = async (path: string, seconds: number, body?: URLSearchParams) => {
    const response = await fetch(`${base}${path}`, {
      method: body ? 'POST' : 'GET',
      body,
      headers: { Authorization: `Token ${token}`, Accept: 'application/json' },
      signal: AbortSignal.timeout(seconds * 1000),
    });
    if (response.status === 401 || response.status === 403) {
      throw new HttpError(502, 'Delhivery refused the key. Check DELHIVERY_TOKEN in backend/.env.');
    }
    if (!response.ok) throw new Error(`Delhivery answered ${response.status}`);
    return response.json() as Promise<unknown>;
  };

  return {
    name: 'Delhivery',
    test,
    async serves(pin) {
      const answer = pinSchema.parse(await ask(`/c/api/pin-codes/json/?filter_codes=${pin}`, 4));
      const found = answer.delivery_codes.find((code) => code.postal_code.pin === pin)?.postal_code;
      return found?.pre_paid === 'Y' && !found.remarks?.trim();
    },
    async book(order, grams) {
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
        products_desc: 'Press-on nails, nail glue and nail tools',
        quantity: String(order.items.reduce((sum, item) => sum + item.qty, 0)),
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
        throw new HttpError(
          502,
          `Delhivery didn’t give a clear answer. Look for ${order.id} in Delhivery One. If it is there, type its tracking number here. If not, try again.`,
        );
      }
      const [parcel] = answer.packages;
      if (parcel?.status === 'Success' && parcel.waybill) return parcel.waybill;

      const reason = [parcel?.remarks ?? []].flat().join(' ') || answer.rmk || 'no reason given';
      throw new HttpError(
        409,
        /duplicate order/i.test(reason)
          ? `${order.id} is already booked. Copy its tracking number from Delhivery One.`
          : `Delhivery didn’t book it: ${reason}`,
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
