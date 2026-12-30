/**
 * The four policy pages. Fees, windows and times come from the settings the admin can change, so
 * these pages can never disagree with what checkout charges. The rules are the owner's; a lawyer
 * should check the wording before launch (PLACEHOLDERS.md).
 */
import { formatINR } from '@/lib/format';
import { storeConfig } from '@/lib/config';
import type { PaymentMethod, ShopSettings } from '@/lib/schemas';

interface PolicySection {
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

const days = (range: { min: number; max: number }) => `${range.min} to ${range.max} business days`;
const KEEP = storeConfig.policies.keep;
const years = (count: number) => (count === 1 ? '1 year' : `${count} years`);
const FORM = 'the “Cancel or report a problem” form, under Help at the foot of every page';

const shippingPolicy = ({ shipping, returns, payments }: ShopSettings): Policy => ({
  slug: 'shipping-policy',
  title: 'Shipping policy',
  lead: 'How Veraah sets are made, packed and delivered across India.',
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
      heading: 'Making your order',
      paragraphs: [
        `We make nail sets after you order them. Making and packing an order takes ${days(shipping.dispatchDays)}. We then give it to the courier (${shipping.courier}) and email you the tracking number.`,
      ],
    },
    {
      id: 'delivery-times',
      heading: 'Delivery times',
      paragraphs: [
        `Delivery takes ${days(shipping.standardEtaDays)} after we send your order. Weekends and public holidays are not counted.`,
      ],
    },
    {
      id: 'shipping-fees',
      heading: 'Delivery fee',
      paragraphs: [
        `Delivery is ${formatINR(shipping.standardFee)}, and free when your sets and tools come to ${formatINR(shipping.freeShippingThreshold)} or more. The fee is added at checkout.`,
        ...(payments.giftCards
          ? [
              'Gift cards are delivered by email, so they cost nothing to ship and do not count towards free delivery.',
            ]
          : []),
      ],
    },
    {
      id: 'damaged-parcels',
      heading: 'Damaged or lost parcels',
      paragraphs: [
        `Please film yourself opening the parcel. If something is damaged or wrong, tell us within ${returns.damagedReportWindowHours} hours of delivery. Our cancellation and refund policy says what we do then, and what happens if a parcel never arrives.`,
      ],
    },
  ],
});

const returnsPolicy = ({ returns, contact }: ShopSettings): Policy => ({
  slug: 'returns-policy',
  title: 'Cancellation and refund policy',
  lead: `You can cancel within ${returns.cancelWindowHours} hours. We replace an order that arrives damaged or wrong. We do not take back or exchange anything for another reason.`,
  sections: [
    {
      id: 'cancelling',
      heading: 'Cancelling an order',
      paragraphs: [
        `You can cancel an order within ${returns.cancelWindowHours} hours of placing it. You get all your money back, with the delivery fee. After that we have started on your order, so we cannot cancel it.`,
        `To cancel, use ${FORM}, or write to ${contact.supportEmail}.`,
      ],
    },
    {
      id: 'no-returns',
      heading: 'No returns or exchanges',
      paragraphs: [
        'We make each set after you order it, and nails are worn on the skin. So we cannot take back or exchange a set because it does not fit or you no longer want it. Please measure your nails with our sizing guide before you order.',
        'Tools, such as the sizing kit, cannot be returned or exchanged either, unless they arrive damaged or wrong.',
      ],
    },
    {
      id: 'damaged',
      heading: 'If your order arrives damaged',
      paragraphs: ['We send you a replacement, free of charge.'],
    },
    {
      id: 'wrong',
      heading: 'If you get the wrong item',
      paragraphs: [
        'We collect the wrong item from you and send you the right one. Both are free of charge.',
      ],
    },
    {
      id: 'how-to-report',
      heading: 'How to report a damaged or wrong item',
      paragraphs: [
        `Tell us within ${returns.damagedReportWindowHours} hours of delivery, through ${FORM}. Then email us at ${contact.supportEmail}:`,
      ],
      list: [
        'a video of you opening the parcel',
        'photos of the damage, or of the wrong item',
        'your order number',
      ],
    },
    {
      id: 'cannot-replace',
      heading: 'If we cannot replace it, or it never arrives',
      paragraphs: [
        'You choose: another set, or all your money back. If your parcel does not arrive, tell us and we will check with the courier first.',
      ],
    },
    {
      id: 'refunds',
      heading: 'Refunds',
      paragraphs: [
        `We send a refund to the source account, the one you paid from. It arrives in ${returns.refundTimeline} after we agree to it.`,
      ],
    },
  ],
});

/** "care@veraah.in or +91 98765 43210" */
const reach = ({ contact, seller }: ShopSettings) =>
  [contact.supportEmail, seller.phone].filter(Boolean).join(' or ');

/** Who to complain to, once the admin has a name. The times are from India's e-commerce rules of 2020. */
const complaints = (settings: ShopSettings): PolicySection[] =>
  settings.seller.name
    ? [
        {
          id: 'complaints',
          heading: 'Complaints',
          paragraphs: [
            `${settings.seller.name} handles complaints, also about your personal details (the “grievance officer”). Write to ${reach(settings)}. We confirm your complaint within 48 hours and settle it within one month.`,
          ],
        },
      ]
    : [];

const privacyPolicy = (settings: ShopSettings): Policy => ({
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
        'The items you order, with your nail sizes if you choose Custom, and the payment method you choose. We never keep full card numbers.',
        'If you make an account: your name, email address, mobile number and a scrambled form of your password that nobody can read back. The account shows every order and custom request sent with that email address. The name, address and phone only show for those you sent while signed in.',
        'Messages you send us through the contact form.',
        'Your email address, if you join the newsletter or ask to be told when a set is back in stock. For that you can add your phone number.',
        ...(settings.payments.byHand
          ? [
              'The UTR of your payment, the number we look for in our bank account. It stays with your order.',
            ]
          : []),
        ...(settings.payments.giftCards
          ? ['A gift card recipient’s name and email, used only to send them the card.']
          : []),
        'For a custom order: your name, email, WhatsApp number, nail sizes, design ideas and event date, and the photos and messages we send each other. Everyone who has the link to your private page can see them.',
        'For a review: your name, city, rating and words. Your name and city are published with the review.',
        'For a problem with an order: your order number, email, the item, what happened, and the video and photos you email us.',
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
        settings.payments.byHand
          ? 'Your UPI app and our bank handle your payment. Our bank shows us your name, your UPI ID and the amount.'
          : 'Payment providers handle your payment.',
        'Resend sends our emails. It handles your email address and what the email says, such as your order number, items and total. Messages and requests you send us through this site also reach us through Resend.',
        ...(settings.whatsapp
          ? [
              'WhatsApp, a service of Meta, brings you the news about your orders and what is back in stock, as well as our emails, and the code that checks your mobile number. It handles your number and what the message says. Messages and requests you send us can reach us through WhatsApp too.',
            ]
          : []),
        'Google stores some of our product photos. When your browser loads one, Google can see your IP address and which browser you use.',
      ],
    },
    {
      id: 'how-long',
      heading: 'How long we keep it',
      paragraphs: [
        'Your account and your reviews stay until you ask us to delete them, and your newsletter address until you stop the newsletter. If you asked to be told when something is back in stock, we keep your address, and your number if you added it, for that until we have told you.',
        `Our shop deletes messages, reports of a problem and custom order requests that were never paid for, with their photos, by itself after ${years(KEEP.messageYears)}. We clear old messages from our mailbox and old backup copies by hand, so those can take a little longer.`,
        'Orders stay with your name, address, phone number and email address: they are our sales records, which we must keep. A custom order you paid for also stays with its messages and photos, which show what we agreed.',
      ],
    },
    {
      id: 'your-choices',
      heading: 'Your choices',
      paragraphs: [
        'You can ask to see, correct or delete the details we hold about you at any time, by contacting us. We can’t delete our sales records, see above. To stop the newsletter, use the link at the end of each one, or ask us.',
        'To have your details deleted, write to us from the email address you used, with or without an account. We then delete your account, your messages, your sign-ups and our notes about you. Your orders stay complete, with any notes on them, as sales records. If you wrote reviews, tell us which ones: we don’t store your email address with them.',
      ],
    },
    ...complaints(settings),
  ],
});

const WAYS_TO_PAY: Record<PaymentMethod, string> = {
  upi: 'UPI',
  card: 'card',
  wallet: 'wallet',
};
/** "UPI, card or wallet" */
const either = new Intl.ListFormat('en-GB', { type: 'disjunction' });

const termsOfService = (settings: ShopSettings): Policy => ({
  slug: 'terms-of-service',
  title: 'Terms of service',
  lead: 'The terms that govern your use of the Veraah storefront.',
  sections: [
    ...(settings.seller.name
      ? [
          {
            id: 'who-we-are',
            heading: 'Who you buy from',
            paragraphs: [
              `Veraah is run by ${[settings.seller.name, settings.seller.address].filter(Boolean).join(', ')}. You can reach us at ${reach(settings)}.`,
            ],
          },
        ]
      : []),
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
        'All prices are in Indian rupees. An order is confirmed when you receive a confirmation from us. We may cancel an order, with a full refund, if we cannot make it or a price was shown by mistake.',
      ],
    },
    {
      id: 'payments',
      heading: 'Payments',
      paragraphs: [
        settings.payments.byHand
          ? 'You pay by UPI, directly to our UPI ID, and send us the UTR of your payment. We check each payment ourselves, so an order is confirmed once we have found yours. An order nobody pays for within 24 hours is cancelled.'
          : settings.payments.methods.length > 0
            ? `You pay online when you order, by ${either.format(settings.payments.methods.map((method) => WAYS_TO_PAY[method]))}.`
            : 'You pay online when you order.',
      ],
    },
    {
      id: 'shipping-and-refunds',
      heading: 'Delivery, cancelling and refunds',
      paragraphs: [
        'These follow our shipping policy and our cancellation and refund policy, which are part of these terms.',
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
    ...complaints(settings),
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
