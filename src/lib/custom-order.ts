/** Custom order request: form values → validated input, with India's date for "not in the past". */
import { toIsoDate } from '@/lib/format';
import { toNationalMobile } from '@/lib/india';
import { customOrderInputSchema, type CustomOrderInput } from '@/lib/schemas';

export type CustomOrderField = keyof CustomOrderInput;
export type CustomOrderForm = Record<CustomOrderField, string>;
export type CustomOrderErrors = Partial<Record<CustomOrderField, string>>;

export function parseCustomOrder(
  form: CustomOrderForm,
  now = new Date(),
): { ok: true; data: CustomOrderInput } | { ok: false; errors: CustomOrderErrors } {
  const errors: CustomOrderErrors = {};
  const parsed = customOrderInputSchema.safeParse({
    ...form,
    // Empty optional fields arrive as '' from the inputs.
    eventDate: form.eventDate || undefined,
    whatsapp: form.whatsapp.trim() ? toNationalMobile(form.whatsapp) : undefined,
  });
  if (!parsed.success) {
    for (const issue of parsed.error.issues)
      errors[issue.path[0] as CustomOrderField] ??= issue.message;
  }
  if (!errors.eventDate && form.eventDate && form.eventDate < toIsoDate(now)) {
    errors.eventDate = 'Choose today or a later date';
  }
  if (Object.keys(errors).length > 0 || !parsed.success) return { ok: false, errors };
  return { ok: true, data: parsed.data };
}
