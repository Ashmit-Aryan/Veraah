/** Custom orders, for the customer. `token` is the secret in the link to their private page. */
import { z } from 'zod';
import {
  customOrderPageSchema,
  type CustomOrderInput,
  type CustomOrderPage,
  type PayingInput,
} from '@/lib/schemas';
import { request } from './http';

const post = <T>(path: string, schema: z.ZodType<T>, body: unknown) =>
  request(path, schema, { method: 'POST', body });

export interface CustomMessageInput {
  text?: string;
  /** In base64. */
  jpeg?: string;
}
export const photoSchema = z.object({ photo: z.string() });

export const submitCustomOrder = (input: CustomOrderInput) =>
  post(
    'custom-orders',
    z.object({ message: z.string(), reference: z.string(), token: z.string() }),
    input,
  );
export const getCustomOrder = (token: string): Promise<CustomOrderPage> =>
  post('custom-orders/open', customOrderPageSchema, { token });
export const sendCustomMessage = (token: string, message: CustomMessageInput) =>
  post('custom-orders/messages', customOrderPageSchema, { token, ...message });
export const getCustomPhoto = (token: string, id: number) =>
  post('custom-orders/photo', photoSchema, { token, id });
/** `expectedTotal` is the total that was shown: if the real one differs, nothing is paid. */
export const payCustomOrder = (token: string, paying: PayingInput, expectedTotal: number) =>
  post('custom-orders/pay', customOrderPageSchema, { token, ...paying, expectedTotal });
