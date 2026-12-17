/** Card form checks for the demo checkout. Only the last four digits ever leave the form. */

export type CardErrors = Partial<Record<'cardNumber' | 'cardExpiry' | 'cardCvc', string>>;

/** A card is valid in the month printed on it; it expires on the first day of the next month. */
export function validateCard(
  card: { cardNumber: string; cardExpiry: string; cardCvc: string },
  now = new Date(),
): CardErrors {
  const errors: CardErrors = {};
  if (!/^\d{12,19}$/.test(card.cardNumber.replace(/\s/g, '')))
    errors.cardNumber = 'Enter a valid card number';
  const match = /^(\d{2})\s*\/\s*(\d{2})$/.exec(card.cardExpiry);
  const month = Number(match?.[1]);
  const expiresAt = match ? new Date(2000 + Number(match[2]), month, 1) : null; // first day after expiry month
  if (!match || month < 1 || month > 12 || !expiresAt || expiresAt <= now)
    errors.cardExpiry = 'Enter a valid expiry (MM/YY)';
  if (!/^\d{3,4}$/.test(card.cardCvc)) errors.cardCvc = 'Enter the 3 or 4 digit CVC';
  return errors;
}
