import { describe, expect, it } from 'vitest';
import { validateCard } from '../src/lib/card';

const now = new Date(2026, 11, 18); // 18 Dec 2026
const card = { cardNumber: '4242 4242 4242 4242', cardExpiry: '12/30', cardCvc: '123' };

describe('validateCard', () => {
  it('accepts a good card', () => {
    expect(validateCard(card, now)).toEqual({});
    expect(validateCard({ ...card, cardCvc: '1234' }, now)).toEqual({});
  });

  it('a card is good through the end of its printed month', () => {
    expect(validateCard({ ...card, cardExpiry: '12/26' }, now)).toEqual({}); // this month
    expect(validateCard({ ...card, cardExpiry: '11/26' }, now).cardExpiry).toBeTruthy(); // last month
    expect(validateCard({ ...card, cardExpiry: '01/27' }, now)).toEqual({}); // next month
    expect(validateCard({ ...card, cardExpiry: '12/25' }, now).cardExpiry).toBeTruthy();
    expect(validateCard({ ...card, cardExpiry: '12 / 26' }, now)).toEqual({}); // spaces are fine
  });

  it('rejects impossible months and unreadable expiry', () => {
    for (const cardExpiry of ['13/30', '00/30', '1/30', '12-30', '', 'ab/cd']) {
      expect(validateCard({ ...card, cardExpiry }, now).cardExpiry, cardExpiry).toBeTruthy();
    }
  });

  it('checks the number length and the CVC', () => {
    expect(validateCard({ ...card, cardNumber: '4242' }, now).cardNumber).toBeTruthy();
    expect(
      validateCard({ ...card, cardNumber: '4242 4242 4242 42ab' }, now).cardNumber,
    ).toBeTruthy();
    expect(validateCard({ ...card, cardCvc: '12' }, now).cardCvc).toBeTruthy();
    expect(validateCard({ ...card, cardCvc: '12345' }, now).cardCvc).toBeTruthy();
    expect(validateCard({ ...card, cardCvc: '12a' }, now).cardCvc).toBeTruthy();
  });
});
