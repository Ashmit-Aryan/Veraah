/**
 * FAQ entries and the pure filter behind the FAQ page. Fees, windows and times come from
 * the settings the admin can change, so answers cannot disagree with checkout.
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
  returns: 'Cancelling and refunds',
  care: 'Care',
};

const range = (r: { min: number; max: number }) => `${r.min} to ${r.max} business days`;

export const faqEntries = ({ shipping, returns, contact }: ShopSettings): FaqEntry[] => [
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
      'Yes. Choose the size Custom on any set and give us a size from 0 to 9 for each of your ten fingers. It costs the same.',
  },
  {
    id: 'sizing-kit',
    category: 'sizing',
    question: 'What is the sizing kit?',
    answer:
      'It is a reusable kit of ten clear tips in sizes 0 to 9. You can try sizes at home before you order a set.',
  },
  {
    id: 'in-the-box',
    category: 'application',
    question: 'What comes in the box?',
    answer:
      'Ten press-on nails and a kit to put them on: nail glue, sticky tabs, a cuticle pusher and an alcohol pad. You also get a handwritten thank-you card and a small gift.',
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
    question: 'Should I use sticky tabs or glue?',
    answer:
      'Your box has both. Sticky tabs come off more easily, which suits an evening. Nail glue holds for longer. How long a set stays on depends on your nails and on what your hands do.',
  },
  {
    id: 'water',
    category: 'application',
    question: 'Can I wash my hands and shower with them on?',
    answer:
      'Keep your hands dry for the first 2 hours. After that, everyday handwashing is fine. Long soaks and very hot water shorten how long a set stays on.',
  },
  {
    id: 'remove',
    category: 'application',
    question: 'How do I take them off?',
    answer:
      'Soak your nails in warm, soapy water with a little oil for 10 to 15 minutes, then lift each one gently with a cuticle pusher. Do not force them.',
  },
  {
    id: 'shipping-cost',
    category: 'shipping',
    question: 'How much does delivery cost?',
    answer: `Delivery is ${formatINR(shipping.standardFee)}, and free when your sets and tools come to ${formatINR(shipping.freeShippingThreshold)} or more.`,
  },
  {
    id: 'delivery-time',
    category: 'shipping',
    question: 'How long will my order take?',
    answer: `We make each set after you order it, which takes ${range(shipping.dispatchDays)}. Delivery then takes ${range(shipping.standardEtaDays)}.`,
  },
  {
    id: 'cash-on-delivery',
    category: 'shipping',
    question: 'Can I pay cash on delivery?',
    answer: 'No. You pay online, and we start on your set once we have the payment.',
  },
  {
    id: 'where-we-ship',
    category: 'shipping',
    question: 'Do you ship everywhere in India?',
    answer: `We ship from ${shipping.shipsFrom} to most PIN codes. Enter your PIN code in your bag to check yours.`,
  },
  {
    id: 'cancel-order',
    category: 'returns',
    question: 'Can I cancel my order?',
    answer: `Yes, within ${returns.cancelWindowHours} hours of placing it, and you get all your money back. After that we are already making your set. Use “Cancel or report a problem” under Help at the foot of the page.`,
  },
  {
    id: 'return-a-set',
    category: 'returns',
    question: 'Can I return or exchange an order?',
    answer:
      'No, not sets and not tools. We make each set after you order it, so we cannot take it back or change it for another size. Please check the sizing guide before you order. If your order arrives damaged or wrong, we replace it.',
  },
  {
    id: 'damaged-parcel',
    category: 'returns',
    question: 'My order arrived damaged. What now?',
    answer: `We replace it free of charge. Tell us within ${returns.damagedReportWindowHours} hours of delivery, through “Cancel or report a problem” under Help, and email the video of you opening the parcel and photos of the damage to ${contact.supportEmail}.`,
  },
  {
    id: 'wrong-item',
    category: 'returns',
    question: 'I got the wrong item. What now?',
    answer: `Tell us within ${returns.damagedReportWindowHours} hours of delivery, with your opening video and photos. We collect the wrong item and send you the right one. Both are free.`,
  },
  {
    id: 'never-arrived',
    category: 'returns',
    question: 'What if my order never arrives?',
    answer:
      'Tell us, and we will check with the courier. If it is lost, or if we cannot replace a damaged set, you choose: another set, or all your money back.',
  },
  {
    id: 'refund-time',
    category: 'returns',
    question: 'When will I get my refund?',
    answer: `Your refund goes back to the source account, the one you paid from, in ${returns.refundTimeline} after we agree to it.`,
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
      'Gently file the old tab or glue off the back of each press-on, wipe it with an alcohol pad and let it dry.',
  },
  {
    id: 'store',
    category: 'care',
    question: 'How should I store my set?',
    answer: 'Keep it in its box, flat and dry, away from direct heat and sunlight.',
  },
  {
    id: 'natural-nails',
    category: 'care',
    question: 'Will they harm my natural nails?',
    answer:
      'Follow our guide when you put them on and take them off. Never pull or pry a nail off, and give your nails a rest between sets if they feel sensitive.',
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
