/** What shoppers send in. Each answer is a message to show; the backend also emails the team. */
import { z } from 'zod';
import type {
  ContactInput,
  CustomOrderInput,
  NewsletterInput,
  NotifyMeInput,
  ReturnRequestInput,
  ReviewInput,
} from '@/lib/schemas';
import { request } from './http';

const sentSchema = z.object({ message: z.string() });
const requestSentSchema = sentSchema.extend({ reference: z.string() });
const post = <T>(path: string, schema: z.ZodType<T>, body: unknown) =>
  request(path, schema, { method: 'POST', body });

export const subscribeNewsletter = (input: NewsletterInput) =>
  post('newsletter', sentSchema, input);
/** The token is in the link at the end of each newsletter. */
export const unsubscribeNewsletter = (token: string) =>
  post('newsletter/unsubscribe', sentSchema, { token });
export const notifyMe = (input: NotifyMeInput) => post('notify-me', sentSchema, input);
export const submitContactForm = (input: ContactInput) => post('contact', sentSchema, input);
/** It waits in the admin until the team publishes it. */
export const submitReview = (input: ReviewInput) => post('reviews', sentSchema, input);
export const submitReturnRequest = (input: ReturnRequestInput) =>
  post('returns', requestSentSchema, input);
export const submitCustomOrder = (input: CustomOrderInput) =>
  post('custom-orders', requestSentSchema, input);
