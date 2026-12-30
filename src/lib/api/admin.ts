/** The admin's side of the backend. Every call needs an admin's sign-in cookie, so only the browser makes them. */
import { z } from 'zod';
import type { DiscountForm, ProductForm, quoteSchema } from '@/lib/admin';
import {
  adminDiscountSchema,
  adminLetterSchema,
  adminPostSchema,
  bundleSchema,
  collectionSchema,
  contactInputSchema,
  customMessageSchema,
  customOrderSchema,
  imageRefSchema,
  lookSchema,
  ORDER_STATUSES,
  orderSchema,
  productSchema,
  returnRequestInputSchema,
  reviewSchema,
  settingsSchema,
  whatsAppStatusSchema,
  type BundleItem,
  type AdminPost,
  type Collection,
  type ImageRef,
  type InstagramTile,
  instagramAccountSchema,
  instagramTileSchema,
  type Look,
  type Product,
  type Settings,
  type SizeChart,
  type Variant,
} from '@/lib/schemas';
import { photoSchema, waitingSchema, type CustomMessageInput } from './custom-orders';
import { ApiError, request, type RequestOptions } from './http';

/** Told when the sign-in has ended, so the gate can ask for it again. */
export const signedOut = new EventTarget();

async function admin<T>(path: string, schema: z.ZodType<T>, options?: RequestOptions): Promise<T> {
  try {
    return await request(`admin/${path}`, schema, options);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      signedOut.dispatchEvent(new Event('change'));
    }
    throw error;
  }
}

/** For saves whose answer isn't used: the screen reads its list again. */
const saved = z.unknown();
const remove = (path: string) => admin(path, saved, { method: 'DELETE' });
const part = encodeURIComponent;

const status = z.enum(['active', 'draft']);

/* Dashboard ---------------------------------------------------------------------------------- */

/** The figures come from the orders themselves (`salesSummary`), for the period on the screen. */
const summarySchema = z.object({
  statusCounts: z.record(z.enum(['all', ...ORDER_STATUSES]), z.number()),
  lowStock: z.array(
    z.object({ variantId: z.string(), sku: z.string(), name: z.string(), stock: z.number() }),
  ),
  pendingReviews: z.number(),
  newCustomRequests: z.number(),
  openMessages: z.number(),
});

export const getAdminSummary = () => admin('summary', summarySchema);

/* Photos ------------------------------------------------------------------------------------- */

/** `jpeg` is what `shrinkPhoto` gives. The answer is the photo's address in the shop. */
export const uploadPhoto = (jpeg: string) =>
  admin('photos', z.object({ src: z.string() }), { method: 'POST', body: { jpeg } });

/* Journal, lookbook and Instagram ------------------------------------------------------------- */

export const getAdminPosts = () => admin('posts', z.array(adminPostSchema));
export type PostForm = Pick<AdminPost, 'title' | 'text' | 'cover' | 'products' | 'status'>;
/** `slug` is null for a new post. */
export const savePost = (slug: string | null, body: PostForm) =>
  slug === null
    ? admin('posts', adminPostSchema, { method: 'POST', body })
    : admin(`posts/${part(slug)}`, adminPostSchema, { method: 'PUT', body });
export const deletePost = (slug: string) => remove(`posts/${part(slug)}`);

/** Every look, also those whose set isn't on sale. */
export const getAdminLooks = () => admin('lookbook', z.array(lookSchema));
export const saveLooks = (body: Look[]) => admin('lookbook', saved, { method: 'PUT', body });
/** The answer has the photos the shop fetched from the posts. */
export const saveInstagramTiles = (body: InstagramTile[]) =>
  admin('instagram', z.array(instagramTileSchema), { method: 'PUT', body });

export const getInstagramAccount = () => admin('instagram-account', instagramAccountSchema);
export const connectInstagram = (token: string) =>
  admin('instagram-account', instagramAccountSchema, { method: 'PUT', body: { token } });
export const disconnectInstagram = () =>
  admin('instagram-account', instagramAccountSchema, { method: 'DELETE' });

export const saveSizeCharts = (body: SizeChart[]) =>
  admin('size-charts', saved, { method: 'PUT', body });

/* Products and stock ------------------------------------------------------------------------- */

/** Looser than the shop's product: a draft may still miss its texts and photo. */
const adminProductSchema = productSchema.extend({
  shortDescription: z.string(),
  description: z.string(),
  images: z.array(imageRefSchema),
  status,
});
export type AdminProduct = z.infer<typeof adminProductSchema>;

export const getAdminProducts = () => admin('products', z.array(adminProductSchema));

export const createAdminProduct = (
  input: Pick<Product, 'shapes' | 'lengths'> | { category: 'tools' },
) => admin('products', adminProductSchema, { method: 'POST', body: input });

export type ProductEdit = ProductForm &
  Pick<Product, 'colorFamily' | 'finish'> & {
    variantPrices: Record<string, number>;
    images?: ImageRef[];
    shortDescription?: string;
    details?: Product['details'];
  };
export const saveAdminProduct = (slug: string, body: ProductEdit) =>
  admin(`products/${part(slug)}`, adminProductSchema, { method: 'PUT', body });

export const deleteProduct = (slug: string) => remove(`products/${part(slug)}`);

export const addVariant = (
  slug: string,
  body: Pick<Variant, 'shape' | 'length' | 'sizeSet' | 'price'>,
) => admin(`products/${part(slug)}/variants`, saved, { method: 'POST', body });
export const deleteVariant = (id: string) => remove(`variants/${part(id)}`);

/** The colours and finishes to choose from. */
const optionsSchema = z.object({
  colour: z.array(z.string()),
  finish: z.array(z.string()),
  shape: z.array(z.string()),
});
export type ProductOptions = z.infer<typeof optionsSchema>;

export const getProductOptions = () => admin('options', optionsSchema);
export const addProductOption = (kind: keyof ProductOptions, name: string) =>
  admin(`options/${kind}`, saved, { method: 'POST', body: { name } });
export const deleteProductOption = (kind: keyof ProductOptions, name: string) =>
  remove(`options/${kind}/${part(name)}`);

/** `from` is the count on the screen: a sale made meanwhile refuses the change. */
export const saveStock = (variantId: string, stock: number, from: number) =>
  admin(`stock/${part(variantId)}`, saved, { method: 'POST', body: { stock, from } });

export const getStockLog = () =>
  admin(
    'stock-log',
    z.array(
      z.object({
        at: z.string(),
        variantId: z.string(),
        label: z.string(),
        from: z.number(),
        to: z.number(),
      }),
    ),
  );

/* Collections (the list itself is the shop's own, `getCollections`) ----------------------------- */

export type CollectionForm = Pick<Collection, 'title' | 'mood' | 'description' | 'story' | 'image'>;
export const createCollection = (body: CollectionForm) =>
  admin('collections', collectionSchema, { method: 'POST', body });
export const updateCollection = (slug: string, body: CollectionForm) =>
  admin(`collections/${part(slug)}`, collectionSchema, { method: 'PUT', body });
export const deleteCollection = (slug: string) => remove(`collections/${part(slug)}`);

/* Bundles and codes -------------------------------------------------------------------------- */

const adminBundleSchema = bundleSchema.extend({ status, publishedAt: z.string().optional() });
export type AdminBundle = z.infer<typeof adminBundleSchema>;

export const getAdminBundles = () => admin('bundles', z.array(adminBundleSchema));

export interface BundleForm {
  name: string;
  description: string;
  price: number;
  items: BundleItem[];
}
/** A new bundle starts as a draft. */
export const createBundle = (body: BundleForm) =>
  admin('bundles', adminBundleSchema, { method: 'POST', body });
export const updateBundle = (slug: string, body: BundleForm & Pick<AdminBundle, 'status'>) =>
  admin(`bundles/${part(slug)}`, adminBundleSchema, { method: 'PUT', body });
export const patchBundle = (slug: string, body: Partial<Pick<AdminBundle, 'price' | 'status'>>) =>
  admin(`bundles/${part(slug)}`, adminBundleSchema, { method: 'PATCH', body });

export const deleteBundle = (slug: string) => remove(`bundles/${part(slug)}`);

export const getAdminDiscounts = () => admin('discounts', z.array(adminDiscountSchema));
export const createDiscount = (body: DiscountForm) =>
  admin('discounts', saved, { method: 'POST', body });
export const patchDiscount = (code: string, next: 'active' | 'paused') =>
  admin(`discounts/${part(code)}`, saved, { method: 'PATCH', body: { status: next } });

export const deleteDiscount = (code: string) => remove(`discounts/${part(code)}`);

/* Orders and customers ----------------------------------------------------------------------- */

const adminOrderSchema = orderSchema.extend({
  notes: z.string(),
  /** `booked`: by the shop itself. `problem`: what the courier refused or didn't answer. */
  parcel: z.object({
    booked: z.boolean(),
    pickup: z.string().nullable(),
    problem: z.string().nullable(),
  }),
});
export type AdminOrder = z.infer<typeof adminOrderSchema>;

export const getAdminOrders = () => admin('orders', z.array(adminOrderSchema));

export interface OrderEdit {
  status?: AdminOrder['status'];
  courier?: string;
  awb?: string;
  notes?: string;
  /** The parcel's weight, for an order that is packed now: that books it. */
  grams?: number;
}
export const patchOrder = (id: string, body: OrderEdit) =>
  admin(`orders/${part(id)}`, adminOrderSchema, { method: 'PATCH', body });
/** Whether the money for an unpaid order came, and the UTR it was looked for with. */
export const decidePayment = (id: string, received: boolean, utr: string) =>
  admin(`orders/${part(id)}/payment`, adminOrderSchema, {
    method: 'POST',
    body: { received, utr },
  });
/** Tries a failed booking again. The answer is the order, with its tracking number or the problem. */
export const bookParcel = (id: string, grams: number) =>
  admin(`orders/${part(id)}/parcel`, adminOrderSchema, { method: 'POST', body: { grams } });
export const askPickup = (id: string) =>
  admin(`orders/${part(id)}/pickup`, adminOrderSchema, { method: 'POST' });
/** The address of a PDF to print. It works for a short time only. */
export const getParcelLabel = (id: string) =>
  admin(`orders/${part(id)}/label`, z.object({ url: z.url({ protocol: /^https$/ }) }));

const customerSchema = z.object({
  email: z.string(),
  name: z.string(),
  phone: z.string(),
  city: z.string(),
  orders: z.array(orderSchema),
  spend: z.number(),
  sizes: z.array(z.string()),
  note: z.string(),
});
export type AdminCustomer = z.infer<typeof customerSchema>;

export const getAdminCustomers = () => admin('customers', z.array(customerSchema));
export const saveCustomerNote = (email: string, note: string) =>
  admin('customers/note', saved, { method: 'PUT', body: { email, note } });
export const forgetCustomer = (email: string) =>
  admin('customers/forget', saved, { method: 'POST', body: { email } });

/* Reviews, requests and messages ------------------------------------------------------------- */

const adminReviewSchema = reviewSchema.extend({ reply: z.string() });
export type AdminReview = z.infer<typeof adminReviewSchema>;

export const getAdminReviews = () => admin('reviews', z.array(adminReviewSchema));
export const patchReview = (id: string, body: { status?: AdminReview['status']; reply?: string }) =>
  admin(`reviews/${part(id)}`, saved, { method: 'PATCH', body });
export const deleteReview = (id: string) => remove(`reviews/${part(id)}`);

const customRequestSchema = customOrderSchema.extend({ unread: z.boolean() });
const openRequestSchema = customRequestSchema.extend({
  messages: z.array(customMessageSchema),
  /** Says which state of it this is, for asking what is newer. */
  version: z.string().default(''),
});
const requestListSchema = z.object({ requests: z.array(customRequestSchema), version: z.string() });

export const getAdminCustomRequests = () => admin('custom-requests', z.array(customRequestSchema));
/** With its messages. This marks them as read. */
export const getAdminCustomRequest = (id: string) =>
  admin(`custom-requests/${part(id)}`, openRequestSchema);
/** Accepts it with a price, or declines it. The customer gets an email that there is news. */
export const decideCustomRequest = (
  id: string,
  body: z.infer<typeof quoteSchema> | { status: 'declined'; message: string },
) => admin(`custom-requests/${part(id)}`, saved, { method: 'PATCH', body });
/** Gives the request back with its messages, the new one too. */
export const writeToCustomer = (id: string, body: CustomMessageInput) =>
  admin(`custom-requests/${part(id)}/messages`, openRequestSchema, { method: 'POST', body });
/** Answers once the list differs from the `version` that is shown. */
export const waitForCustomRequests = (seen: string, signal: AbortSignal) =>
  admin('custom-requests/wait', waitingSchema(requestListSchema), {
    method: 'POST',
    body: { seen },
    signal,
  });
/** Answers once the request or its messages differ from the `version` that is shown. */
export const waitForCustomRequest = (id: string, seen: string, signal: AbortSignal) =>
  admin('custom-requests/wait', waitingSchema(openRequestSchema), {
    method: 'POST',
    body: { id, seen },
    signal,
  });
/** The page shows the messages up to `last`, so the next one sends no email. */
export const markCustomRequestRead = (id: string, last: number) =>
  admin(`custom-requests/${part(id)}/read`, saved, { method: 'POST', body: { last } });
export const getAdminCustomPhoto = (id: string, message: number) =>
  admin(`custom-requests/${part(id)}/photos/${message}`, photoSchema);

const messageFields = {
  id: z.string(),
  createdAt: z.string(),
  status: z.enum(['open', 'done']),
};
const messageSchema = z.discriminatedUnion('kind', [
  contactInputSchema.extend({ ...messageFields, kind: z.literal('contact') }),
  returnRequestInputSchema.extend({
    ...messageFields,
    kind: z.literal('return'),
    reason: z.string(), // older requests had other reasons
  }),
]);
export type AdminMessage = z.infer<typeof messageSchema>;

export const getAdminMessages = () => admin('messages', z.array(messageSchema));
export const patchMessage = (id: string, next: AdminMessage['status']) =>
  admin(`messages/${part(id)}`, saved, { method: 'PATCH', body: { status: next } });

/* Newsletter --------------------------------------------------------------------------------- */

export const getSubscribers = () =>
  admin('newsletter', z.array(z.object({ email: z.string(), createdAt: z.string() })));
export const removeSubscriber = (email: string) =>
  admin('newsletter/remove', saved, { method: 'POST', body: { email } });

export const getLetters = () => admin('letters', z.array(adminLetterSchema));
/** `id` is null for a new one. */
export const saveLetter = (id: number | null, body: { subject: string; text: string }) =>
  admin(id === null ? 'letters' : `letters/${id}`, adminLetterSchema, {
    method: id === null ? 'POST' : 'PUT',
    body,
  });
export const deleteLetter = (id: number) => remove(`letters/${id}`);
export const sendLetter = (id: number) =>
  admin(`letters/${id}/send`, adminLetterSchema, { method: 'POST' });
export const stopLetter = (id: number) =>
  admin(`letters/${id}/stop`, adminLetterSchema, { method: 'POST' });

/* Settings ----------------------------------------------------------------------------------- */

export const saveSettings = (body: Settings) =>
  admin('settings', settingsSchema, { method: 'PUT', body });

const signatureSchema = z.object({ signature: z.string().nullable() });
export const getSignature = () => admin('signature', signatureSchema);
/** `jpeg` is what `shrinkPhoto` gives. */
export const saveSignature = (jpeg: string) =>
  admin('signature', saved, { method: 'PUT', body: { jpeg } });
export const deleteSignature = () => remove('signature');

/* News by WhatsApp --------------------------------------------------------------------------- */

export const getWhatsApp = () => admin('whatsapp', whatsAppStatusSchema);
export const connectWhatsApp = () => admin('whatsapp', whatsAppStatusSchema, { method: 'POST' });
export const disconnectWhatsApp = () =>
  admin('whatsapp', whatsAppStatusSchema, { method: 'DELETE' });

/** The owner's own number, for the shop's news to them. */
const ownerPhoneSchema = z.object({ phone: z.string() });
export const getOwnerPhone = () => admin('whatsapp/owner', ownerPhoneSchema);
export const saveOwnerPhone = (phone: string) =>
  admin('whatsapp/owner', ownerPhoneSchema, { method: 'PUT', body: { phone } });
