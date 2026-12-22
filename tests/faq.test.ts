import { BETWEEN_SIZES_TIP } from '../src/lib/sizing';
import { describe, expect, it } from 'vitest';
import { FAQ_CATEGORY_LABELS, faqEntries, filterFaq, parseFaqCategory } from '../src/lib/faq';
import { formatINR } from '../src/lib/format';
import { FAQ_CATEGORIES } from '../src/lib/schemas';
import { changedSettings } from './setup';

const FAQ_ENTRIES = faqEntries(changedSettings);

const none = { category: null, query: '' } as const;
const answer = (id: string) => FAQ_ENTRIES.find((entry) => entry.id === id)!.answer;

describe('FAQ data', () => {
  it('has unique ids and at least four questions in each of the five categories', () => {
    expect(new Set(FAQ_ENTRIES.map((e) => e.id)).size).toBe(FAQ_ENTRIES.length);
    for (const category of FAQ_CATEGORIES) {
      expect(
        FAQ_ENTRIES.filter((e) => e.category === category).length,
        category,
      ).toBeGreaterThanOrEqual(4);
      expect(FAQ_CATEGORY_LABELS[category]).toBeTruthy();
    }
  });

  it('states the fees, times and windows that are set now', () => {
    const { shipping, returns } = changedSettings;
    const cost = answer('shipping-cost');
    expect(cost).toContain(formatINR(shipping.standardFee));
    expect(cost).toContain(formatINR(shipping.freeShippingThreshold));
    expect(cost).toContain(formatINR(shipping.expressFee));
    expect(answer('cash-on-delivery')).toContain(formatINR(shipping.codFee));
    expect(answer('delivery-time')).toContain(
      `${shipping.standardEtaDays.min} to ${shipping.standardEtaDays.max}`,
    );
    expect(answer('return-a-set')).toContain(`${returns.windowDays} days`);
    expect(answer('refund-time')).toContain(returns.refundTimeline);
    expect(answer('damaged-parcel')).toContain(`${returns.damagedReportWindowHours} hours`);
  });
});

describe('filterFaq', () => {
  it('returns everything with no filter', () => {
    expect(filterFaq(FAQ_ENTRIES, none)).toHaveLength(FAQ_ENTRIES.length);
  });

  it('keeps only the chosen category', () => {
    const returns = filterFaq(FAQ_ENTRIES, { category: 'returns', query: '' });
    expect(returns.length).toBeGreaterThan(0);
    expect(returns.every((e) => e.category === 'returns')).toBe(true);
  });

  it('matches word starts in the question or the answer, any order', () => {
    const ids = (query: string) =>
      filterFaq(FAQ_ENTRIES, { category: null, query }).map((e) => e.id);
    expect(ids('refund')).toContain('refund-time'); // in a question
    expect(ids('glue')).toContain('tabs-or-glue'); // "brush-on glue" is only in the answer
    expect(ids('ship')).toContain('shipping-cost'); // prefix of "shipping"
    expect(ids('days delivery')).toContain('delivery-time'); // both words, in either order
    expect(ids('ipping')).toEqual([]); // not the start of any word
  });

  it('combines category and search, and can return nothing', () => {
    const both = filterFaq(FAQ_ENTRIES, { category: 'shipping', query: 'refund' });
    expect(both).toEqual([]);
    expect(filterFaq(FAQ_ENTRIES, { category: 'shipping', query: 'cod' }).length).toBe(2); // "PIN code" twice
    expect(filterFaq(FAQ_ENTRIES, { category: 'returns', query: 'refund' }).length).toBeGreaterThan(
      0,
    );
  });

  it('does not break on characters that mean something in a pattern', () => {
    expect(filterFaq(FAQ_ENTRIES, { category: null, query: '(' })).toEqual([]);
    expect(() => filterFaq(FAQ_ENTRIES, { category: null, query: '[a-' })).not.toThrow();
  });
});

describe('parseFaqCategory', () => {
  it('accepts the five categories and treats anything else as "all"', () => {
    expect(parseFaqCategory('care')).toBe('care');
    expect(parseFaqCategory('nonsense')).toBeNull();
    expect(parseFaqCategory(null)).toBeNull();
  });
});

describe('FAQ and sizing guide', () => {
  it('give the same between-sizes advice', () => {
    const answer = FAQ_ENTRIES.find((e) => e.id === 'between-sizes')!.answer;
    expect(BETWEEN_SIZES_TIP).toContain(answer);
  });
});
