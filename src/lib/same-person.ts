/**
 * Whether two orders are from the same customer: for codes that work once per customer, and for
 * codes only for a first order. Orders keep what was typed; the forms made here are only compared.
 * shortcut: someone with a new email address, a new phone and another address counts as someone new.
 * To close that too, send a code to the phone, or give each customer a code of their own.
 */

export interface Person {
  /** The account they were signed in to. */
  userId?: number | null;
  emails: string[];
  phone?: string;
  address?: { street: string; pin: string };
}

/** Mail to "name+anything" reaches "name", and Gmail also ignores dots. */
export function canonicalEmail(typed: string): string {
  const [name = '', domain = ''] = typed.trim().toLowerCase().split('@');
  const inbox = name.replace(/(?<=.)\+.*$/, '');
  return domain === 'gmail.com' || domain === 'googlemail.com'
    ? `${inbox.replaceAll('.', '')}@gmail.com`
    : `${inbox}@${domain}`;
}

/** The last ten digits, so with or without +91. Empty when there are fewer. */
export const canonicalPhone = (typed: string) =>
  /\d{10}$/.exec(typed.replace(/\D/g, ''))?.[0] ?? '';

/** Shorter ones, such as "Flat 12", are the same for many homes. So is a building's name without a number. */
const MIN_STREET = 8;

/** Spaces, commas and capitals don't make another address. Empty when it says too little. */
export function canonicalAddress({ street, pin }: { street: string; pin: string }): string {
  const letters = street
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]/gu, ''); // \p{M}: the vowel signs of Hindi and other scripts
  return letters.length < MIN_STREET || !/\p{N}/u.test(letters) ? '' : `${pin} ${letters}`;
}

/** Everything that says who someone is. Two people are the same when they share any of it. */
const marksOf = ({ userId, emails, phone, address }: Person) =>
  [
    userId && `account ${userId}`,
    ...emails.map(canonicalEmail),
    phone && canonicalPhone(phone),
    address && canonicalAddress(address),
  ].filter(Boolean);

export function samePerson(a: Person, b: Person): boolean {
  const known = marksOf(a);
  return marksOf(b).some((mark) => known.includes(mark));
}
