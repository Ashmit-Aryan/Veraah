/**
 * The four policy pages. Fees, windows and times come from the settings the admin can change, so
 * these pages can never disagree with what checkout charges. Draft copy: the business and a lawyer
 * should review it before launch (see the notes in the README).
 */
import { formatINR } from '@/lib/format';
import { storeConfig } from '@/lib/config';
import type { PaymentMethod, ShopSettings } from '@/lib/schemas';

export interface PolicySection {
  id: string;
  heading: string;
  paragraphs: string[];
  list?: string[];
}

export interface Policy {
  slug: string;
  title: string;
  lead: string;
  sections: PolicySection[];
}

/** The one promise for a damaged or wrong set; the shipping and returns pages both use it. */
export const DAMAGED_REMEDY = 'replace it or refund you';
const days = (range: { min: number; max: number }) => `${range.min} to ${range.max} business days`;

const shippingPolicy = ({ shipping, returns, payments }: ShopSettings): Policy => ({
  slug: 'shipping-policy',
  title: 'Shipping policy',
  lead: 'How Veraah sets are packed, dispatched and delivered across India.',
  sections: [
    {
      id: 'where-we-ship',
      heading: 'Where we ship',
      paragraphs: [
        `We ship from ${shipping.shipsFrom} to most PIN codes in India. Enter your PIN code in your bag to see if we deliver to you and how long it takes.`,
      ],
    },
    {
      id: 'dispatch',
      heading: 'Dispatch',
      paragraphs: [
        `Orders are packed and handed to the courier (${shipping.courier}) within ${shipping.dispatchWindowHours} hours. Made-to-order sets, such as the Atelier Keepsake, take longer, and their product page says so.`,
      ],
    },
    {
      id: 'shipping-fees',
      heading: 'Shipping fees',
      paragraphs: ['Prices include GST. Shipping is added at checkout.'],
      list: [
        `Standard shipping is ${formatINR(shipping.standardFee)}, and free when your sets and tools come to ${formatINR(shipping.freeShippingThreshold)} or more.`,
        `Express shipping is ${formatINR(shipping.expressFee)}.`,
        `Cash on Delivery adds ${formatINR(shipping.codFee)}.`,
        ...(payments.giftCards
          ? [
              'Gift cards are delivered by email, so they cost nothing to ship and do not count towards free shipping.',
            ]
          : []),
      ],
    },
    {
      id: 'delivery-times',
      heading: 'Delivery times',
      paragraphs: [
        `Standard delivery takes ${days(shipping.standardEtaDays)} after dispatch. Express delivery takes ${days(shipping.expressEtaDays)} after dispatch. Weekends and public holidays are not counted.`,
      ],
    },
    {
      id: 'damaged-parcels',
      heading: 'Damaged parcels',
      paragraphs: [
        `If your parcel arrives damaged, tell us within ${returns.damagedReportWindowHours} hours of delivery, with a photo of the parcel and the set. We will ${DAMAGED_REMEDY}.`,
      ],
    },
  ],
});

const returnsPolicy = ({ returns }: ShopSettings): Policy => ({
  slug: 'returns-policy',
  title: 'Returns policy',
  lead: `How returns and exchanges work: unopened sets within ${returns.windowDays} days of delivery, and what happens if a set arrives damaged.`,
  sections: [
    {
      id: 'return-window',
      heading: 'Return window',
      paragraphs: [
        `You can return or exchange a set within ${returns.windowDays} days of delivery if it is unopened${returns.waxSealIntact ? ' and its wax seal is intact' : ''}.`,
        'For hygiene, we cannot take back sets that have been opened or worn.',
      ],
    },
    {
      id: 'how-to-return',
      heading: 'How to return',
      paragraphs: [
        `Use the Start a return form, under Help at the foot of every page, to tell us the order number and what you would like to do. Once we approve the request, we schedule a pickup within ${returns.pickupWindowHours} hours.`,
      ],
    },
    {
      id: 'refunds',
      heading: 'Refunds',
      paragraphs: [
        `After we inspect the returned set, your refund goes back to the way you paid, in ${returns.refundTimeline}. Shipping fees are not refunded unless the set was damaged or wrong.`,
      ],
    },
    {
      id: 'damaged-or-wrong',
      heading: 'Damaged or wrong sets',
      paragraphs: [
        `Report a damaged or wrong set within ${returns.damagedReportWindowHours} hours of delivery, with a photo. We will ${DAMAGED_REMEDY}, at no cost to you.`,
      ],
    },
    {
      id: 'sizing-exchanges',
      heading: 'Sizing exchanges',
      paragraphs: [
        'Not the right fit? Use the sizing guide first, then exchange an unopened set for another size within the return window.',
      ],
    },
  ],
});

const privacyPolicy = ({ payments }: ShopSettings): Policy => ({
  slug: 'privacy-policy',
  title: 'Privacy policy',
  lead: 'What Veraah collects when you shop with us, what stays on your device, who we share it with and how to ask us to delete it.',
  sections: [
    {
      id: 'what-we-collect',
      heading: 'What we collect',
      paragraphs: ['We collect only what we need to take and deliver your order.'],
      list: [
        'Your name, email address, phone number and delivery address.',
        'The items you order, and the payment method you choose. We never keep full card numbers.',
        'If you make an account: your name, email address and a scrambled form of your password that nobody can read back.',
        'Messages you send us through the contact form.',
        'Your email address, if you join the newsletter or ask to be told when a set is back in stock.',
        ...(payments.giftCards
          ? ['A gift card recipient’s name and email, used only to send them the card.']
          : []),
        'For a custom order: your name, email, WhatsApp number if you give it, nail sizes, design ideas and event date.',
        'For a review: your name, city, rating and words. Your name and city are published with the review.',
        'For a return: your order number, email, the set and your reason.',
      ],
    },
    {
      id: 'on-your-device',
      heading: 'What stays on your device',
      paragraphs: [
        'Your bag, wishlist, recent searches and most recent order are saved in your browser so they are still there when you come back. While you are signed in, a cookie keeps you signed in, and signing out removes it. Clearing your browser data removes everything from your device.',
      ],
    },
    {
      id: 'how-we-use-it',
      heading: 'How we use it',
      paragraphs: [
        'We use your details to pack and deliver your order, answer your questions and, if you agreed, send you our newsletter. We do not sell your details.',
      ],
    },
    {
      id: 'sharing',
      heading: 'Who we share it with',
      paragraphs: [
        'We share only what each of these needs to do its work, or what the law requires.',
      ],
      list: [
        'Delivery partners get your name, phone number and address so they can deliver.',
        'Payment providers handle your payment.',
        'Resend sends our emails. It handles your email address and what the email says, such as your order number, items and total. Messages and requests you send us through this site also reach us through Resend.',
        'Google stores some of our product photos. When your browser loads one, Google can see your IP address and which browser you use.',
      ],
    },
    {
      id: 'your-choices',
      heading: 'Your choices',
      paragraphs: [
        'You can ask to see, correct or delete the details we hold about you, or unsubscribe from emails at any time, by contacting us.',
      ],
    },
  ],
});

const WAYS_TO_PAY: Record<PaymentMethod, string> = {
  upi: 'UPI',
  card: 'card',
  wallet: 'wallet',
  cod: 'cash on delivery where it is available for your PIN code',
};
/** "UPI, card or wallet" */
const either = new Intl.ListFormat('en-GB', { type: 'disjunction' });

const termsOfService = ({ payments }: ShopSettings): Policy => ({
  slug: 'terms-of-service',
  title: 'Terms of service',
  lead: 'The terms that govern your use of the Veraah storefront.',
  sections: [
    {
      id: 'using-the-site',
      heading: 'Using the site',
      paragraphs: [
        'By using this site you agree to these terms. Please use it lawfully and do not try to disrupt it or access areas that are not meant for you.',
      ],
    },
    {
      id: 'orders-and-prices',
      heading: 'Orders and prices',
      paragraphs: [
        'All prices are in Indian rupees and include GST. An order is confirmed when you receive a confirmation from us. We may cancel an order, with a full refund, if an item is out of stock or a price was shown by mistake.',
      ],
    },
    {
      id: 'payments',
      heading: 'Payments',
      paragraphs: [
        `You can pay by ${either.format(payments.methods.map((method) => WAYS_TO_PAY[method]))}. Cash on delivery orders carry a small fee, shown at checkout.`,
      ],
    },
    {
      id: 'shipping-and-returns',
      heading: 'Shipping and returns',
      paragraphs: [
        'Delivery and returns follow our shipping policy and returns policy, which are part of these terms.',
      ],
    },
    {
      id: 'our-content',
      heading: 'Our content',
      paragraphs: [
        'The designs, photographs, illustrations and text on this site belong to Veraah. Please do not copy them without asking.',
      ],
    },
    {
      id: 'liability-and-law',
      heading: 'Liability and governing law',
      paragraphs: [
        'We are not responsible for losses we could not reasonably foresee. These terms follow the laws of India.',
      ],
    },
  ],
});

export const policyPages = (settings: ShopSettings): Policy[] => [
  shippingPolicy(settings),
  returnsPolicy(settings),
  privacyPolicy(settings),
  termsOfService(settings),
];

/** For the sitemap, which needs only the addresses. */
export const POLICY_SLUGS = [
  'shipping-policy',
  'returns-policy',
  'privacy-policy',
  'terms-of-service',
];

export const LAST_UPDATED = storeConfig.policies.lastUpdated;
