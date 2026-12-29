import { describe, expect, it } from 'vitest';
import {
  canonicalAddress,
  canonicalEmail,
  canonicalPhone,
  samePerson,
  type Person,
} from '../src/lib/same-person';

describe('the form used to compare', () => {
  it('email: lower case, without what follows a plus', () => {
    expect(canonicalEmail(' Ananya.M+Sale@Example.com ')).toBe('ananya.m@example.com');
    expect(canonicalEmail('ananya+a+b@example.com')).toBe('ananya@example.com');
    // Nothing would be left of these, so they stay as they are.
    expect(canonicalEmail('+a@example.com')).not.toBe(canonicalEmail('+b@example.com'));
  });

  it('email: Gmail ignores dots, and has two names', () => {
    expect(canonicalEmail('An.an.ya+1@googlemail.com')).toBe('ananya@gmail.com');
    expect(canonicalEmail('ananya@gmail.com')).toBe('ananya@gmail.com');
    expect(canonicalEmail('an.anya@notgmail.com')).toBe('an.anya@notgmail.com');
  });

  it('phone: the last ten digits, or nothing when there are fewer', () => {
    for (const typed of ['9876543210', '+91 98765 43210', '098765-43210']) {
      expect(canonicalPhone(typed)).toBe('9876543210');
    }
    expect(canonicalPhone('98765')).toBe('');
  });

  it('address: the PIN code and the street’s letters and digits', () => {
    const typed = canonicalAddress({ pin: '400050', street: '14B, Pali Hill Residences.' });
    expect(typed).toBe('400050 14bpalihillresidences');
    expect(canonicalAddress({ pin: '400050', street: '14-b pali-hill RESIDENCES' })).toBe(typed);
    expect(canonicalAddress({ pin: '201301', street: 'मकान नंबर 12, गली 5' })).not.toBe(
      canonicalAddress({ pin: '201301', street: 'मकान नंबर 12, गली 6' }),
    );
  });

  it('address: a street of fewer than eight letters and digits says too little', () => {
    expect(canonicalAddress({ pin: '400050', street: 'Flat - 123' })).toBe('');
    expect(canonicalAddress({ pin: '400050', street: 'Flat - 1234' })).toBe('400050 flat1234');
    // Neighbours who type only the building's name
    expect(canonicalAddress({ pin: '400050', street: 'Pali Hill Residences' })).toBe('');
  });
});

describe('the same person', () => {
  const ananya: Person = {
    userId: 7,
    emails: ['ananya@example.com'],
    phone: '9876543210',
    address: { pin: '400050', street: '14B Pali Hill Residences' },
  };
  const other: Person = {
    userId: 8,
    emails: ['rhea@example.com'],
    phone: '9000000001',
    address: { pin: '411001', street: '2 Lake Road' },
  };

  it('is one with the same account, email, phone or address', () => {
    expect(samePerson(ananya, other)).toBe(false);
    for (const same of ['userId', 'emails', 'phone', 'address'] as const) {
      expect(samePerson(ananya, { ...other, [same]: ananya[same] }), same).toBe(true);
    }
    expect(samePerson(ananya, { emails: ['x@example.com', 'Ananya+2@example.com'] })).toBe(true);
  });

  it('is not one because the same things are missing', () => {
    expect(samePerson({ emails: [] }, { emails: [] })).toBe(false);
    const short = { emails: [], phone: '1', address: { pin: '400050', street: 'Home' } };
    expect(samePerson(short, short)).toBe(false);
    const guest = { ...other, userId: null };
    expect(samePerson({ ...ananya, userId: null }, guest)).toBe(false);
  });

  it('is not one because they live in the same street, or in the same house of another town', () => {
    const next = { ...other, address: { pin: '400050', street: '14C Pali Hill Residences' } };
    expect(samePerson(ananya, next)).toBe(false);
    const elsewhere = { ...other, address: { ...ananya.address!, pin: '400051' } };
    expect(samePerson(ananya, elsewhere)).toBe(false);
  });
});
