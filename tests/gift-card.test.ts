import { describe, expect, it } from 'vitest';
import {
  giftCardAmount,
  giftCardLine,
  parseGiftCard,
  type GiftCardForm,
} from '../src/lib/gift-card';
import { cartItemSchema } from '../src/lib/schemas';

const form = (patch: Partial<GiftCardForm> = {}): GiftCardForm => ({
  amount: '1000',
  customAmount: '',
  recipientName: 'Riya',
  recipientEmail: 'riya@example.com',
  note: '',
  deliveryDate: '2026-12-25',
  ...patch,
});
// 20:00 UTC on 24 Dec is already 25 Dec in India.
const lateOn24thUtc = new Date('2026-12-24T20:00:00Z');

describe('gift cards', () => {
  it('takes a preset, or a whole custom amount from ₹500 to ₹10,000', () => {
    expect(giftCardAmount({ amount: '2000', customAmount: '' })).toBe(2000);
    const custom = (customAmount: string) => giftCardAmount({ amount: 'custom', customAmount });
    expect(custom('500')).toBe(500);
    expect(custom('10000')).toBe(10000);
    expect([custom('499'), custom('10001'), custom('750.5'), custom(''), custom('1e3')]).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it('delivers from today in India, not today in UTC', () => {
    expect(parseGiftCard(form({ deliveryDate: '2026-12-25' }), lateOn24thUtc).ok).toBe(true);
    expect(parseGiftCard(form({ deliveryDate: '2026-12-24' }), lateOn24thUtc)).toEqual({
      ok: false,
      errors: { deliveryDate: 'Choose today or a later date' },
    });
  });

  it('reports each bad field once, and a valid form makes a valid bag line', () => {
    const bad = parseGiftCard(
      form({
        amount: 'custom',
        customAmount: '50',
        recipientName: ' ',
        recipientEmail: 'x',
        deliveryDate: '',
      }),
      lateOn24thUtc,
    );
    expect(bad.ok).toBe(false);
    expect(Object.keys(bad.ok ? {} : bad.errors).sort()).toEqual([
      'customAmount',
      'deliveryDate',
      'recipientEmail',
      'recipientName',
    ]);

    const good = parseGiftCard(form({ note: '  Happy birthday  ' }), lateOn24thUtc);
    if (!good.ok) throw new Error('expected a valid form');
    expect(good.details).toMatchObject({ amount: 1000, note: 'Happy birthday' });
    const line = giftCardLine(good.details, 'a');
    expect(cartItemSchema.parse(line)).toMatchObject({
      key: 'giftcard:a',
      unitPrice: 1000,
      qty: 1,
    });
    expect(giftCardLine(good.details, 'b').key).not.toBe(line.key);
  });
});
