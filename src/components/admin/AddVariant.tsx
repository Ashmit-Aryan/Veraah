/** Adds one shape, length and size to a nail set, with its own price. */
import { useState, type SyntheticEvent } from 'react';
import { addVariant, type AdminProduct } from '@/lib/api';
import { formatVariantOptions, titleCase } from '@/lib/product-card';
import { LENGTHS, SIZE_SETS, type Variant } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { card, cardTitle } from './parts';
import { useSave } from './useSave';

export default function AddVariant({
  product,
  shapes,
  onSaved,
}: {
  product: AdminProduct;
  /** All the shop's shapes (Products, "Colours, finishes and shapes"). */
  shapes: string[];
  onSaved: () => void;
}) {
  const choices = [
    ['shape', 'Shape', shapes],
    ['length', 'Length', LENGTHS],
    ['sizeSet', 'Size', SIZE_SETS],
  ] as const;
  const { save, saving } = useSave();
  const [form, setForm] = useState({
    shape: product.shapes[0]!,
    length: product.lengths[0]!,
    sizeSet: product.sizeSets[0]!,
    price: String(product.price),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const field = (name: keyof typeof form) => ({
    id: `variant-${name}`,
    className: 'field-input',
    value: form[name],
    onChange: (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [name]: event.target.value })),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `variant-${name}-error` : undefined,
  });

  const add = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const body = {
      ...form,
      price: (form.price.trim() === '' ? undefined : Number(form.price)) as number,
    };
    const problems = await save(
      () => addVariant(product.slug, body),
      `Added ${formatVariantOptions(body as unknown as Variant)}`,
    );
    if (problems) {
      focusFirstInvalid(() => setErrors(problems), element);
      return;
    }
    setErrors({});
    onSaved();
  };

  return (
    <form
      noValidate
      className={`${card} flex flex-col gap-md`}
      aria-labelledby="add-variant-title"
      onSubmit={(event) => void add(event)}
    >
      <h2 id="add-variant-title" className={cardTitle}>
        Add a variant
      </h2>
      <div className="grid gap-md sm:grid-cols-3">
        {choices.map(([name, label, values]) => (
          <div key={name}>
            <label htmlFor={`variant-${name}`} className="field-label">
              {label}
            </label>
            <select {...field(name)}>
              {values.map((value) => (
                <option key={value} value={value}>
                  {name === 'sizeSet' ? value : titleCase(value)}
                </option>
              ))}
            </select>
            <ErrorText id={`variant-${name}-error`} message={errors[name]} />
          </div>
        ))}
        <div>
          <label htmlFor="variant-price" className="field-label">
            Price (₹)
          </label>
          <input {...field('price')} inputMode="numeric" />
          <ErrorText id="variant-price-error" message={errors.price} />
        </div>
      </div>
      <button type="submit" className="btn btn-secondary self-start" disabled={saving}>
        Add variant
      </button>
    </form>
  );
}
