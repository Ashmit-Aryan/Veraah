import { z } from 'zod';
import { toNationalMobile } from '@/lib/india';
import { PRICE_MAX } from '@/lib/price-scale';

// Zod would try `new Function` to speed up validation; the Content Security Policy forbids it.
z.config({ jitless: true });

/* ==========================================================================
   Shared option lists (single source of truth for selectors, filters & data)
   ========================================================================== */

/** The shapes a new shop starts with, in this order. The admin adds and deletes shapes (Products). */
export const SHAPES = ['almond', 'coffin', 'oval', 'square', 'squoval', 'stiletto'] as const;
export const LENGTHS = ['short', 'medium', 'long'] as const;
/** 'Custom': the shopper chooses a size for each finger. */
export const SIZE_SETS = ['XS', 'S', 'M', 'L', 'Custom'] as const;

export const PRODUCT_CATEGORIES = ['sets', 'tools'] as const;
const PRODUCT_TAGS = ['new', 'bestseller', 'sale', 'bundle', 'tool'] as const;

export const ORDER_STATUSES = [
  'new',
  'packed',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
] as const;
export const PAYMENT_METHODS = ['upi', 'card', 'wallet'] as const;

export const FAQ_CATEGORIES = ['sizing', 'application', 'shipping', 'returns', 'care'] as const;
/** The lowest budget for a custom set, in rupees. */
const CUSTOM_BUDGET_MIN = 500;
/** How many announcements the bar can take turns with. */
export const MAX_ANNOUNCEMENTS = 10;
/** What can be wrong with an order. Sets that fit badly or were a mistake are not taken back. */
const RETURN_REASONS = ['cancel', 'damaged', 'wrong-item', 'not-arrived'] as const;

/** Written the way web addresses are ("long-almond"), as the shop's filters use it. */
export const shapeSchema = z
  .string()
  .max(30)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Choose a shape');
export const lengthSchema = z.enum(LENGTHS);
/** The full set is no longer made; sets and orders from before may still have it. */
export const sizeSetSchema = z.enum([...SIZE_SETS, '24-Nail Full Set']);
export const orderStatusSchema = z.enum(ORDER_STATUSES);
const paymentMethodSchema = z.enum(PAYMENT_METHODS);

export type Shape = z.infer<typeof shapeSchema>;
export type Length = z.infer<typeof lengthSchema>;
export type SizeSet = z.infer<typeof sizeSetSchema>;
export type PaymentMethod = z.infer<typeof paymentMethodSchema>;

/* ==========================================================================
   Small reusable field primitives
   ========================================================================== */

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the YYYY-MM-DD date format');
const isoDateTime = z.string().min(1);
const indianMobile = z
  .string()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');
/** A mobile number that may be left empty: then it isn't there. */
export const optionalMobile = z
  .string()
  .transform((typed) => (typed.trim() === '' ? undefined : toNationalMobile(typed)))
  .pipe(indianMobile.optional());
const pincode = z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code');
const orderNumber = z
  .string()
  .trim()
  .toUpperCase() // phone keyboards type "Vrh-2049"
  .regex(/^#?VRH-\d{4,9}$/, 'Order numbers look like VRH-2048');
/** 254 is the longest address there is. */
const emailAddress = (error = 'Enter a valid email address') => z.email(error).max(254, error);
const money = z.number().int().nonnegative();

const nailSize = z.number().int().min(0).max(9);
const handSizesSchema = z.object({
  thumb: nailSize,
  index: nailSize,
  middle: nailSize,
  ring: nailSize,
  pinky: nailSize,
});
/** A size for each of the ten fingers, for a set in the size "Custom". */
export const nailSizesSchema = z.object({ left: handSizesSchema, right: handSizesSchema });
export type HandSizes = z.infer<typeof handSizesSchema>;
export type NailSizes = z.infer<typeof nailSizesSchema>;

/** The sets with fixed sizes, small to large. */
export const CHART_SETS = ['XS', 'S', 'M', 'L'] as const;
const fingerSizes = z.array(nailSize).length(5);

/** The size guide for one tip shape and length. */
export const sizeChartSchema = z
  .object({
    shape: shapeSchema,
    length: lengthSchema,
    /** Millimetres, for sizes 0 to 9. */
    widths: z
      .array(
        z.number({ error: 'Enter a width in mm' }).min(3, 'At least 3 mm').max(30, 'At most 30 mm'),
      )
      .length(10),
    /** The size on each finger, thumb to pinky. */
    sets: z.object({ XS: fingerSizes, S: fingerSizes, M: fingerSizes, L: fingerSizes }),
  })
  .superRefine(({ widths }, ctx) => {
    widths.forEach((width, size) => {
      if (size > 0 && width >= widths[size - 1]!) {
        ctx.addIssue({
          code: 'custom',
          path: ['widths', size],
          message: `Must be narrower than size ${size - 1}`,
        });
      }
    });
  });
export type SizeChart = z.infer<typeof sizeChartSchema>;

export const imageRefSchema = z.object({
  src: z.string().min(1),
  alt: z.string().min(1),
});

export type ImageRef = z.infer<typeof imageRefSchema>;

/** When the admin last changed the record, for search engines. Older records don't know. */
const updatedAt = z.string().optional();

/* Journal, lookbook and Instagram -------------------------------------------------------------- */

/** A Journal post in the shop. How `text` is written: src/lib/post-text.ts. */
export const postSchema = z.object({
  slug: z.string(),
  title: z.string(),
  text: z.string(),
  cover: imageRefSchema,
  /** The products under the post. */
  products: z.array(z.string()),
  /** The day it was first published, YYYY-MM-DD. */
  publishedAt: z.string(),
  updatedAt,
});
export type Post = z.infer<typeof postSchema>;

/** The same in the admin, where a draft may still miss its cover and date. */
export const adminPostSchema = postSchema.extend({
  cover: imageRefSchema.nullable(),
  publishedAt: z.string().nullable(),
  status: z.enum(['draft', 'published']),
});
export type AdminPost = z.infer<typeof adminPostSchema>;

/** A photo in the lookbook, and the set it shows. */
export const lookSchema = z.object({
  photo: z.string(),
  title: z.string().trim().min(2, 'Enter a title').max(60, 'Keep it to 60 characters'),
  productSlug: z.string().min(1, 'Choose the set in the photo'),
});
export type Look = z.infer<typeof lookSchema>;

/** A photo on Home that opens its Instagram post. */
export const instagramTileSchema = z.object({
  photo: z.string(),
  alt: z.string().trim().min(2, 'Say what the photo shows').max(200, 'Keep it to 200 characters'),
  url: z
    .string()
    .trim()
    .regex(
      /^https:\/\/(www\.)?instagram\.com\/([\w.]+\/)?(p|reel|tv)\/[\w-]+/,
      'Paste the link of one Instagram post',
    ),
});
export type InstagramTile = z.infer<typeof instagramTileSchema>;

/** Whether the shop can fetch photos from its Instagram account. The key is never sent back. */
export const instagramAccountSchema = z.object({
  connected: z.boolean(),
  username: z.string().optional(),
  /** True once the key has run out, and a new one is needed. */
  expired: z.boolean().optional(),
});
export type InstagramAccount = z.infer<typeof instagramAccountSchema>;

/* ==========================================================================
   Catalogue
   ========================================================================== */

const variantSchema = z.object({
  id: z.string().min(1), // `${productId}:${shape}:${length}:${sizeSet}`
  sku: z.string().min(1), // e.g. VRH-VO-AMM
  shape: shapeSchema,
  length: lengthSchema,
  sizeSet: sizeSetSchema,
  price: z.number().int().positive(), // whole rupees
  compareAtPrice: z.number().int().positive().optional(),
  stock: z.number().int().min(0),
});

export type Variant = z.infer<typeof variantSchema>;

const productDetailsSchema = z.object({
  inTheBox: z.string().min(1),
  howToApply: z.string().min(1),
  howToRemove: z.string().min(1),
});

/** How many photos a product can have. */
export const MAX_PRODUCT_PHOTOS = 8;

export const productSchema = z.object({
  id: z.string().min(1),
  slug,
  /** Addresses it had before; they lead to today's (findProduct). */
  formerSlugs: z.array(z.string()).optional(),
  name: z.string().min(1),
  category: z.enum(PRODUCT_CATEGORIES),
  /** Many-to-many; the first entry is the primary collection (eyebrow/breadcrumb). Empty for tools. */
  collectionSlugs: z.array(slug),
  eyebrow: z.string().optional(),
  shortDescription: z.string().min(1),
  description: z.string().min(1),
  /** Display / from price in whole rupees. */
  price: z.number().int().positive(),
  compareAtPrice: z.number().int().positive().optional(),
  currency: z.literal('INR'),
  /** From the lists the admin keeps on the Products page. */
  colorFamily: slug,
  finish: slug,
  shapes: z.array(shapeSchema).min(1),
  lengths: z.array(lengthSchema).min(1),
  sizeSets: z.array(sizeSetSchema).min(1),
  images: z.array(imageRefSchema).min(1),
  tags: z.array(z.enum(PRODUCT_TAGS)),
  details: productDetailsSchema,
  variants: z.array(variantSchema).min(1),
  /** Only for nail sets. They are made after the order, so they have no count to run out. */
  soldOut: z.boolean().optional(),
  /** When it was first on sale. From then on its address stays, whatever its name becomes. */
  publishedAt: z.string().optional(),
  updatedAt,
});

export type Product = z.infer<typeof productSchema>;

export const collectionSchema = z.object({
  slug,
  title: z.string().min(1),
  index: z.number().int().min(1), // "Collection 01"
  description: z.string().min(1),
  story: z.string().min(1),
  /** Short tile line on Home, e.g. "Rich & glossy". */
  mood: z.string().min(1),
  image: imageRefSchema,
  accent: z.string().optional(),
  updatedAt,
});

export type Collection = z.infer<typeof collectionSchema>;

export const bundleItemSchema = z.object({
  productSlug: z.string().min(1),
  shape: shapeSchema,
  length: lengthSchema,
  sizeSet: sizeSetSchema,
  qty: z.number().int().min(1).default(1),
});

export const bundleSchema = z.object({
  slug,
  name: z.string().min(1),
  price: z.number().int().positive(),
  compareAtPrice: z.number().int().positive().optional(),
  savings: z.number().int().nonnegative(),
  contents: z.array(z.string().min(1)).min(1),
  description: z.string().min(1),
  image: imageRefSchema,
  items: z.array(bundleItemSchema).min(1),
  updatedAt,
});

export type Bundle = z.infer<typeof bundleSchema>;
export type BundleItem = z.infer<typeof bundleItemSchema>;

export const discountSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{4,20}$/),
  type: z.enum(['percent', 'fixed']),
  value: z.number().int().positive(),
  minOrder: z.number().int().nonnegative(),
  appliesTo: z.enum(['all', 'bundles']).default('all'),
  /** Only for someone who hasn't ordered before. */
  firstOrder: z.boolean().default(false),
  status: z.enum(['active', 'paused']).default('active'),
  startsAt: isoDate.optional(),
  endsAt: isoDate.optional(),
  description: z.string().optional(),
});

export type Discount = z.infer<typeof discountSchema>;

/** A code as the admin sees it, with how many orders used it. Cancelled and refunded ones don't count. */
export const adminDiscountSchema = discountSchema.extend({ uses: z.number().int().nonnegative() });
export type AdminDiscount = z.infer<typeof adminDiscountSchema>;

/* ==========================================================================
   Reviews
   ========================================================================== */

export const reviewSchema = z.object({
  id: z.string().min(1),
  productSlug: z.string().min(1),
  author: z.string().min(1),
  city: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().optional(),
  body: z.string().min(1),
  shape: shapeSchema.optional(),
  length: lengthSchema.optional(),
  sizeSet: sizeSetSchema.optional(),
  photo: z.string().optional(),
  verified: z.boolean().default(false),
  status: z.enum(['published', 'pending', 'hidden']).default('published'),
  /** Seeded preview content, never shown once the site launches (src/lib/api/reviews.ts). */
  demo: z.boolean().default(false),
  createdAt: isoDate,
  /** Veraah's answer, shown under the review. */
  reply: z.string().optional(),
});

export type Review = z.infer<typeof reviewSchema>;

/* ==========================================================================
   Cart, checkout & orders
   ========================================================================== */

export const giftCardDetailsSchema = z.object({
  amount: z.number().int().min(500).max(10000),
  recipientName: z
    .string()
    .min(2, 'Enter the recipient’s name')
    .max(60, 'Keep it to 60 characters'),
  recipientEmail: emailAddress(),
  note: z.string().max(200).optional(),
  deliveryDate: isoDate,
});

export type GiftCardDetails = z.infer<typeof giftCardDetailsSchema>;

export const cartItemSchema = z
  .object({
    key: z.string().min(1),
    /** "custom" is a set made on request. Only its own page can order it, never the bag. */
    kind: z.enum(['variant', 'bundle', 'gift-card', 'custom']),
    productSlug: z.string().optional(),
    variantId: z.string().optional(),
    name: z.string().min(1),
    image: z.string().min(1),
    optionsLabel: z.string().optional(),
    sku: z.string().optional(),
    unitPrice: z.number().int().positive(),
    compareAtPrice: z.number().int().positive().optional(),
    qty: z.number().int().min(1).max(10),
    /** Stock when added; caps the line quantity (a bundle: its scarcest part). Absent for gift cards. */
    stock: z.number().int().min(0).optional(),
    bundleItems: z.array(z.string()).optional(),
    nailSizes: nailSizesSchema.optional(),
    giftCard: giftCardDetailsSchema.optional(),
  })
  .superRefine((item, ctx) => {
    if (item.kind === 'gift-card' && !item.giftCard) {
      ctx.addIssue({
        code: 'custom',
        path: ['giftCard'],
        message: 'Gift card details are required',
      });
    }
    if (item.kind === 'variant' && (!item.productSlug || !item.variantId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['variantId'],
        message: 'Variant lines need a product and variant id',
      });
    }
  });

export type CartItem = z.infer<typeof cartItemSchema>;

export const addressSchema = z.object({
  firstName: z.string().min(2, 'Enter your first name').max(60, 'Keep it to 60 characters'),
  lastName: z.string().min(2, 'Enter your last name').max(60, 'Keep it to 60 characters'),
  street: z.string().min(4, 'Enter your street address').max(200, 'Keep it to 200 characters'),
  city: z.string().min(2, 'Enter your city').max(60, 'Keep it to 60 characters'),
  state: z.string().min(2, 'Select your state').max(60, 'Keep it to 60 characters'),
  pin: pincode,
  phone: indianMobile,
});

export const checkoutInputSchema = z.object({
  email: emailAddress(),
  phone: indianMobile,
  shippingAddress: addressSchema,
  paymentMethod: paymentMethodSchema,
  paymentDetail: z.string().optional(),
  promoCode: z.string().optional(),
  items: z.array(cartItemSchema).min(1, 'Your bag is empty'),
  notes: z.string().max(300).optional(),
});

export type CheckoutInput = z.infer<typeof checkoutInputSchema>;

/** What it takes to pay, for a bag and for a custom order. */
export const payingInputSchema = checkoutInputSchema.pick({
  phone: true,
  shippingAddress: true,
  paymentMethod: true,
  paymentDetail: true,
});
export type PayingInput = z.infer<typeof payingInputSchema>;

const orderTimelineStepSchema = z.object({
  step: z.enum(['placed', 'packed', 'shipped', 'out_for_delivery', 'delivered']),
  label: z.string().min(1),
  timestamp: z.string().optional(),
  done: z.boolean(),
});

/** Typed from a UPI app, often with spaces. */
export const utrSchema = z
  .string()
  .transform((typed) => typed.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{12}$/, 'Type the 12 digits of your payment’s UTR'));

export const orderSchema = z.object({
  id: z.string().regex(/^VRH-\d{4,9}$/),
  createdAt: isoDateTime,
  status: orderStatusSchema,
  paymentStatus: z.enum(['paid', 'pending', 'refunded']),
  paymentLabel: z.string().min(1),
  /** The number of a UPI payment made by hand, as the shopper sent it. Only "paid" means it was found. */
  utr: utrSchema.optional(),
  customer: z.object({
    name: z.string().min(1),
    email: z.email(),
    phone: z.string().min(10),
    city: z.string().min(1),
  }),
  shippingAddress: addressSchema,
  items: z.array(cartItemSchema).min(1),
  subtotal: money,
  discount: money,
  shipping: money,
  total: money,
  promoCode: z.string().optional(),
  etaLabel: z.string().min(1),
  tracking: z
    .object({
      courier: z.string().min(1),
      awb: z.string().min(1),
    })
    .optional(),
  timeline: z.array(orderTimelineStepSchema),
  invoiceNumber: z.string().optional(),
  /** Opens the order's bill at /bill/#<token>. Whoever has it sees the name and address on the bill. */
  billToken: z.string().regex(/^[0-9a-f]{32}$/),
});

export type Order = z.infer<typeof orderSchema>;

/**
 * An order in the account of the email address that was typed in it. Nobody confirmed that address, so
 * who it is for, where it goes and its private links only come with orders placed while signed in to
 * this account.
 */
export const accountOrderSchema = orderSchema.partial({
  customer: true,
  shippingAddress: true,
  billToken: true,
});
export type AccountOrder = z.infer<typeof accountOrderSchema>;

/** The page where an order is paid by hand. */
export const payPageSchema = orderSchema
  .pick({ id: true, status: true, paymentStatus: true, total: true, utr: true })
  .extend({
    /** Null on the link that went by WhatsApp: it opens this page only. */
    billToken: orderSchema.shape.billToken.nullable(),
    /** Where to pay. Null once the shop takes payments in another way. */
    upi: z.object({ id: z.string(), name: z.string() }).nullable(),
    /** Until when the order is kept. */
    payBy: z.string().nullable(),
    /** The number sent before, which the owner couldn't find. */
    refusedUtr: z.string().nullable(),
  });
export type PayPage = z.infer<typeof payPageSchema>;

/** What tracking shows. Order numbers can be guessed, so it holds nothing about the person. */
export const trackedOrderSchema = orderSchema
  .pick({ id: true, createdAt: true, status: true, etaLabel: true, tracking: true, timeline: true })
  .extend({
    items: z.array(
      z.object({
        key: z.string(),
        name: z.string(),
        optionsLabel: z.string().optional(),
        image: z.string(),
        qty: z.number().int().positive(),
      }),
    ),
  });
export type TrackedOrder = z.infer<typeof trackedOrderSchema>;
export type OrderTimelineStep = z.infer<typeof orderTimelineStepSchema>;

/* ==========================================================================
   Forms and account
   ========================================================================== */

export const contactInputSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80),
  email: emailAddress(),
  orderNumber: orderNumber.optional().or(z.literal('')),
  message: z.string().trim().min(10, 'Tell us a little more (at least 10 characters)').max(1500),
});

export type ContactInput = z.infer<typeof contactInputSchema>;

export const newsletterInputSchema = z.object({
  email: emailAddress(),
});

export type NewsletterInput = z.infer<typeof newsletterInputSchema>;

/** A newsletter as the admin sees it: a draft until `startedAt`, then how many got it. */
export const adminLetterSchema = z.object({
  id: z.number().int(),
  subject: z.string(),
  text: z.string(),
  createdAt: z.string(),
  startedAt: z.string().nullable(),
  sent: z.number().int(),
  waiting: z.number().int(),
  failed: z.number().int(),
});

export type AdminLetter = z.infer<typeof adminLetterSchema>;

export const notifyMeInputSchema = z.object({
  productSlug: z.string().min(1),
  variantId: z.string().min(1),
  email: emailAddress(),
  /** Also by WhatsApp, while the shop has it. */
  phone: optionalMobile.optional(),
});

export type NotifyMeInput = z.infer<typeof notifyMeInputSchema>;

export const customOrderInputSchema = z.object({
  measurements: z
    .string()
    .trim()
    .min(5, 'Add your nail widths in millimetres, or the sizes you usually wear')
    .max(400),
  /** Anything else to add; may be empty. Requests from before this box was optional can be long. */
  designNotes: z.string().trim().max(1200),
  /** At most this much, in whole rupees. */
  budget: z
    .number({ error: 'Choose a budget' })
    .int('Choose a budget in whole rupees')
    .min(
      CUSTOM_BUDGET_MIN,
      `Our custom sets start at ₹${CUSTOM_BUDGET_MIN}. Please choose a higher budget`,
    )
    .max(PRICE_MAX, 'Choose a budget up to ₹50,000'),
  eventDate: isoDate.optional(),
  name: z.string().trim().min(2, 'Enter your name').max(80, 'Keep it to 80 characters'),
  email: emailAddress(),
  /** News about it goes here too, while the shop has WhatsApp. */
  whatsapp: indianMobile,
});

export type CustomOrderInput = z.infer<typeof customOrderInputSchema>;

/** A request for a custom set, how far it is, and the order it became. */
export const customOrderSchema = customOrderInputSchema.extend({
  /** Words like "₹1,800–₹2,500" in a request from before the price slider. */
  budget: z.union([z.number(), z.string()]),
  /** Missing in a request from when it was optional. */
  whatsapp: indianMobile.optional(),
  id: z.string(),
  createdAt: isoDateTime,
  /** "quoted" waits for the payment; paying makes it "accepted". */
  status: z.enum(['new', 'quoted', 'accepted', 'declined']),
  quote: money.optional(),
  /** Business days to make it. */
  makingDays: z.number().int().positive().optional(),
  order: orderSchema
    .pick({
      id: true,
      status: true,
      paymentStatus: true,
      total: true,
      etaLabel: true,
      tracking: true,
      billToken: true,
      utr: true,
    })
    .optional(),
});
export type CustomOrder = z.infer<typeof customOrderSchema>;

/** A request in the account of its email address. `token` opens its page: only if it was sent signed in. */
export const accountCustomOrderSchema = customOrderSchema
  .pick({ id: true, createdAt: true, status: true })
  .extend({
    order: orderSchema.pick({ id: true, status: true, paymentStatus: true, utr: true }).optional(),
    token: z.string().optional(),
  });
export type AccountCustomOrder = z.infer<typeof accountCustomOrderSchema>;

export const customMessageSchema = z.object({
  id: z.number().int(),
  sender: z.enum(['customer', 'team']),
  createdAt: isoDateTime,
  text: z.string(),
  /** The picture itself is asked for on its own. */
  hasPhoto: z.boolean(),
  /** The name its page gave it, see `customMessageInputSchema`. */
  clientId: z.string().optional(),
});
export type CustomMessage = z.infer<typeof customMessageSchema>;

/** What the customer's private page shows. */
export const customOrderPageSchema = customOrderSchema.extend({
  shipping: money.optional(),
  total: money.optional(),
  messages: z.array(customMessageSchema),
  /** Says which state of the page this is, for asking what is newer. */
  version: z.string().default(''),
});
export type CustomOrderPage = z.infer<typeof customOrderPageSchema>;

export const customMessageInputSchema = z
  .object({
    text: z.string().trim().max(1200, 'Keep it to 1,200 characters').default(''),
    jpeg: z.string().optional(),
    /** Made up by the page. A second message with the same one is the first, tried again. */
    clientId: z
      .string()
      .regex(/^[\w-]{8,64}$/)
      .optional(),
  })
  .refine(({ text, jpeg }) => text || jpeg, { path: ['text'], message: 'Write a message' });

/** Typed in, not picked from this device's orders, so it works from any browser. */
export const returnRequestInputSchema = z.object({
  orderNumber,
  email: emailAddress('Enter the email used for the order'),
  item: z.string().trim().min(2, 'Tell us which item').max(120),
  reason: z.enum(RETURN_REASONS, { error: 'Choose what happened' }),
  notes: z.string().trim().max(500).optional(),
});

export type ReturnRequestInput = z.infer<typeof returnRequestInputSchema>;

export const trackOrderInputSchema = z.object({
  orderNumber,
  email: emailAddress('Enter the email used for the order'),
});

export type TrackOrderInput = z.infer<typeof trackOrderInputSchema>;

export const signInInputSchema = z.object({
  email: emailAddress(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const signUpInputSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80, 'Keep it to 80 characters'),
  email: emailAddress(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  phone: indianMobile,
  /** From WhatsApp, when the shop sent one to this number. */
  code: z
    .string()
    .regex(/^\d{6}$/, 'Enter the 6 digits of the code')
    .optional(),
});

export const phoneCodeInputSchema = z.object({ phone: indianMobile });
export const accountPhoneInputSchema = signUpInputSchema.pick({ phone: true, code: true });

export const resetPasswordInputSchema = z.object({
  email: emailAddress(),
});

export type SignInInput = z.infer<typeof signInInputSchema>;
export type SignUpInput = z.infer<typeof signUpInputSchema>;

export const authUserSchema = z.object({
  name: z.string().min(1),
  email: z.email(),
  role: z.enum(['shopper', 'admin']),
  phone: z.string().optional(),
});

export const reviewInputSchema = z.object({
  productSlug: z.string().min(1, 'Choose a set'),
  author: z.string().trim().min(2, 'Enter your name').max(80, 'Keep it to 80 characters'),
  city: z.string().trim().min(2, 'Enter your city').max(80, 'Keep it to 80 characters'),
  rating: z.number({ error: 'Choose a rating' }).int().min(1, 'Choose a rating').max(5),
  title: z.string().trim().max(80).optional(),
  body: z.string().trim().min(10, 'Tell us a little more (at least 10 characters)').max(1000),
});

export type ReviewInput = z.infer<typeof reviewInputSchema>;

const savedAddressSchema = addressSchema.extend({
  id: z.string().min(1),
  label: z.string().optional(),
  isDefault: z.boolean().default(false),
});

export const savedProfileSchema = z.object({
  leftHand: handSizesSchema,
  rightHand: handSizesSchema,
  addresses: z.array(savedAddressSchema),
  defaultAddressId: z.string().optional(),
});

export type SavedProfile = z.infer<typeof savedProfileSchema>;

/** Whether the shop has a WhatsApp number to send from. `qr` is the code that links one. */
export const whatsAppStatusSchema = z.discriminatedUnion('state', [
  z.object({ state: z.enum(['off', 'starting']) }),
  z.object({ state: z.literal('scan'), qr: z.string() }),
  z.object({ state: z.enum(['linked', 'reconnecting']), number: z.string() }),
]);
export type WhatsAppStatus = z.infer<typeof whatsAppStatusSchema>;

/* Settings ------------------------------------------------------------- */

const rupees = z
  .number({ error: 'Enter a number' })
  .int('Whole rupees only')
  .nonnegative('Enter 0 or more')
  .max(100_000);
const wholeNumber = z
  .number({ error: 'Enter a number' })
  .int('Whole numbers only')
  .positive('Enter 1 or more')
  .max(1000);
const settingText = z.string().trim().min(1, 'Enter this').max(200);
const dayRange = z
  .object({ min: wholeNumber, max: wholeNumber })
  .refine((d) => d.max >= d.min, { path: ['max'], message: 'Make this the same or more' });

/** What the admin can change on the Settings page. */
export const settingsSchema = z.object({
  shipping: z.object({
    freeShippingThreshold: rupees,
    standardFee: rupees,
    /** Business days to make and pack an order. The default is for settings saved before it existed. */
    dispatchDays: dayRange.default({ min: 3, max: 5 }),
    standardEtaDays: dayRange,
    shipsFrom: settingText,
    courier: settingText,
  }),
  returns: z.object({
    cancelWindowHours: wholeNumber.default(24), // settings saved before this existed
    damagedReportWindowHours: wholeNumber,
    refundTimeline: settingText,
  }),
  contact: z.object({
    supportEmail: z.email('Enter a valid email address'),
    instagramHandle: settingText,
    instagramUrl: z.url({ protocol: /^https$/, error: 'Enter a full https:// address' }),
  }),
  /** Who runs the shop, by law shown to shoppers. Empty ones are left out. Kept out of the public code. */
  seller: z
    .object({
      name: z.string().trim().max(100, 'Keep it to 100 characters'),
      address: z.string().trim().max(300, 'Keep it to 300 characters'),
      phone: z
        .string()
        .trim()
        .regex(/^(\+?\d[\d -]{8,16}\d)?$/, 'Enter a phone number, such as +91 98765 43210'),
    })
    .default({ name: '', address: '', phone: '' }), // settings saved before this existed
  /**
   * The strip above every shop page. It shows the announcements that aren't hidden one after another;
   * without any it tells from what amount shipping is free.
   */
  announcement: z
    .preprocess(
      // Settings saved when the bar had one text.
      (saved) =>
        saved && typeof saved === 'object' && 'text' in saved && !('messages' in saved)
          ? {
              show: (saved as { show?: unknown }).show,
              messages: saved.text ? [{ text: saved.text, hidden: false }] : [],
            }
          : saved,
      z.object({
        show: z.boolean(),
        messages: z
          .array(
            z.object({
              text: z
                .string()
                .trim()
                .min(1, 'Write the announcement, or delete it')
                .max(120, 'Keep it to 120 characters'),
              hidden: z.boolean().default(false),
            }),
          )
          .max(MAX_ANNOUNCEMENTS, `Keep it to ${MAX_ANNOUNCEMENTS} announcements`),
      }),
    )
    .default({ show: true, messages: [] }), // settings saved before this existed
});
export type Settings = z.infer<typeof settingsSchema>;
export type Announcement = Settings['announcement']['messages'][number];

/** The settings plus what the backend works out itself: how to pay, and which pages have content. */
export const shopSettingsSchema = settingsSchema.extend({
  payments: z.object({
    methods: z.array(paymentMethodSchema),
    /** Online payments are pretend: orders are marked paid, but no money moves. */
    demo: z.boolean(),
    /** Shoppers pay the owner's UPI ID, and the owner confirms each payment. */
    byHand: z.boolean(),
    /** Whether gift cards are on sale. */
    giftCards: z.boolean(),
  }),
  /** A courier is connected, so the admin can book parcels. */
  booksParcels: z.boolean(),
  /** News goes by WhatsApp as well as by email. */
  whatsapp: z.boolean(),
  /** Which kinds of pages have something to show. */
  has: z.object({
    collections: z.boolean(),
    bundles: z.boolean(),
    bestsellers: z.boolean(),
    sale: z.boolean(),
    journal: z.boolean(),
    lookbook: z.boolean(),
    sizingKit: z.boolean(),
  }),
});
export type ShopSettings = z.infer<typeof shopSettingsSchema>;
