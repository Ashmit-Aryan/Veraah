/**
 * FAQ entries and the pure filter behind the FAQ page. Fees, windows and times come from
 * the settings the admin can change, so answers cannot disagree with checkout. Draft copy: the business should
 * review every answer before launch (see the README).
 */
import { formatINR } from '@/lib/format';
import { FAQ_CATEGORIES, type ShopSettings } from '@/lib/schemas';
import { BETWEEN_SIZES_ADVICE } from '@/lib/sizing';

export type FaqCategory = (typeof FAQ_CATEGORIES)[number];

export interface FaqEntry {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
}

export const FAQ_CATEGORY_LABELS: Record<FaqCategory, string> = {
  sizing: 'Sizing',
  application: 'Application',
  shipping: 'Shipping',
  returns: 'Returns',
  care: 'Care',
};

const range = (r: { min: number; max: number }) => `${r.min} to ${r.max} business days`;

export const faqEntries = ({ shipping, returns }: ShopSettings): FaqEntry[] => [
  {
    id: 'find-my-size',
    category: 'sizing',
    question: 'How do I find my size?',
    answer:
      'Lay a soft tape or ruler across the widest part of each bare nail and compare it with the 0 to 9 size chart in our sizing guide. It also shows which sizes are in XS, S, M and L. Measure all ten fingers, because your hands may differ.',
  },
  {
    id: 'between-sizes',
    category: 'sizing',
    question: 'What if I am between two sizes?',
    answer: BETWEEN_SIZES_ADVICE,
  },
  {
    id: 'different-sizes',
    category: 'sizing',
    question: 'Can I use a different size on each finger?',
    answer:
      'Yes, and most people do. Each set comes with 24 nails across a range of sizes, so you can match every finger.',
  },
  {
    id: 'sizing-kit',
    category: 'sizing',
    question: 'What is the sizing kit?',
    answer:
      'It is a reusable kit of ten clear tips in sizes 0 to 9. You can try sizes at home before you order a set.',
  },
  {
    id: 'apply-time',
    category: 'application',
    question: 'How long does it take to apply a set?',
    answer:
      'Most people need around ten minutes once they have done it once or twice. Our apply guide walks you through six short steps.',
  },
  {
    id: 'tabs-or-glue',
    category: 'application',
    question: 'Should I use adhesive tabs or glue?',
    answer:
      'Jelly tabs are gentle and last 1 to 3 days, which suits an evening or a weekend. Brush-on glue lasts 7 to 14 days when you want longer wear.',
  },
  {
    id: 'water',
    category: 'application',
    question: 'Can I wash my hands and shower with them on?',
    answer:
      'Keep your nails dry for the first hour. After that, everyday handwashing is fine. Long soaks and very hot water shorten how long a set stays on.',
  },
  {
    id: 'remove',
    category: 'application',
    question: 'How do I take them off?',
    answer:
      'Soak your fingertips in warm, soapy water for about ten minutes, then lift each nail gently from the side with a cuticle stick. Never pull or pry.',
  },
  {
    id: 'shipping-cost',
    category: 'shipping',
    question: 'How much does shipping cost?',
    answer: `Standard shipping is ${formatINR(shipping.standardFee)}, and free when your sets and tools come to ${formatINR(shipping.freeShippingThreshold)} or more. Express shipping is ${formatINR(shipping.expressFee)}.`,
  },
  {
    id: 'delivery-time',
    category: 'shipping',
    question: 'How long will delivery take?',
    answer: `We pack and dispatch within ${shipping.dispatchWindowHours} hours. Standard delivery then takes ${range(shipping.standardEtaDays)}, and express takes ${range(shipping.expressEtaDays)}.`,
  },
  {
    id: 'cash-on-delivery',
    category: 'shipping',
    question: 'Do you offer Cash on Delivery?',
    answer: `Yes, where it is available for your PIN code. Cash on Delivery adds ${formatINR(shipping.codFee)} to your order.`,
  },
  {
    id: 'where-we-ship',
    category: 'shipping',
    question: 'Do you ship everywhere in India?',
    answer: `We ship from ${shipping.shipsFrom} to most PIN codes. Enter your PIN code in your bag to check yours.`,
  },
  {
    id: 'return-a-set',
    category: 'returns',
    question: 'Can I return a set?',
    answer: `Yes, within ${returns.windowDays} days of delivery, if the set is unopened${returns.waxSealIntact ? ' and its wax seal is intact' : ''}. For hygiene, we cannot take back opened or worn sets. To start one, use Start a return under Help at the foot of the page.`,
  },
  {
    id: 'refund-time',
    category: 'returns',
    question: 'When will I get my refund?',
    answer: `After we inspect the returned set, your refund goes back to the way you paid, in ${returns.refundTimeline}.`,
  },
  {
    id: 'damaged-parcel',
    category: 'returns',
    question: 'My parcel arrived damaged. What now?',
    answer: `Tell us within ${returns.damagedReportWindowHours} hours of delivery, with a photo of the parcel and the set. We will replace it or refund you.`,
  },
  {
    id: 'exchange-size',
    category: 'returns',
    question: 'Can I exchange a set for another size?',
    answer: `Yes. Exchange an unopened set within ${returns.windowDays} days of delivery. Once we approve it, we schedule a pickup within ${returns.pickupWindowHours} hours. Use Start a return under Help at the foot of the page.`,
  },
  {
    id: 'reuse',
    category: 'care',
    question: 'Can I wear a set more than once?',
    answer:
      'Yes, that is what they are made for. Remove them gently, clean off the old adhesive, store them flat and dry, and they are ready for next time.',
  },
  {
    id: 'clean',
    category: 'care',
    question: 'How do I clean a set after wearing it?',
    answer:
      'Wash each nail gently with mild soap, take the old tab or glue off the back, and let it dry fully.',
  },
  {
    id: 'store',
    category: 'care',
    question: 'How should I store my set?',
    answer: 'Keep it in its keepsake box, flat and dry, away from direct heat and sunlight.',
  },
  {
    id: 'natural-nails',
    category: 'care',
    question: 'Will they harm my natural nails?',
    answer:
      'Applied and removed the way our guide shows, they are designed to be gentle. Never pull or pry a nail off, and give your nails a rest between sets if they feel sensitive.',
  },
];

export interface FaqFilter {
  category: FaqCategory | null;
  query: string;
}

/** Reads `?category=`; anything that is not a known category means "all". */
export function parseFaqCategory(value: string | null): FaqCategory | null {
  return FAQ_CATEGORIES.find((category) => category === value) ?? null;
}

/** Every word you type must begin a word in the question or answer ("ship" finds "shipping"). */
export function filterFaq(entries: FaqEntry[], { category, query }: FaqFilter): FaqEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter((entry) => {
    if (category && entry.category !== category) return false;
    const haystack = `${entry.question} ${entry.answer}`.toLowerCase();
    return words.every((word) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(word)}`).test(haystack));
  });
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
