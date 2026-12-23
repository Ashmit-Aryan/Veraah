/** Adds one shape, length and size to a nail set, with its own price and stock. */
import { useState, type SyntheticEvent } from 'react';
import { addVariant, type AdminProduct } from '@/lib/api';
import { formatVariantOptions, titleCase } from '@/lib/product-card';
import { LENGTHS, SHAPES, SIZE_SETS, type Variant } from '@/lib/schemas';
import { ErrorText, focusFirstInvalid } from '../islands/formKit';
import { card, cardTitle } from './parts';
import { useSave } from './useSave';

const CHOICES = [
  ['shape', 'Shape', SHAPES],
  ['length', 'Length', LENGTHS],
  ['sizeSet', 'Size', SIZE_SETS],
] as const;

export default function AddVariant({
  product,
  onSaved,
}: {
  product: AdminProduct;
  onSaved: () => void;
}) {
  const { save, saving } = useSave();
  const [form, setForm] = useState({
    shape: product.shapes[0]!,
    length: product.lengths[0]!,
    sizeSet: product.sizeSets[0]!,
    price: String(product.price),
    stock: '0',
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
  const number = (value: string) => (value.trim() === '' ? undefined : Number(value)) as number;

  const add = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const element = event.currentTarget;
    const body = { ...form, price: number(form.price), stock: number(form.stock) };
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
        {CHOICES.map(([name, label, values]) => (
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
        {(
          [
            ['price', 'Price (₹)'],
            ['stock', 'In stock'],
          ] as const
        ).map(([name, label]) => (
          <div key={name}>
            <label htmlFor={`variant-${name}`} className="field-label">
              {label}
            </label>
            <input {...field(name)} inputMode="numeric" />
            <ErrorText id={`variant-${name}-error`} message={errors[name]} />
          </div>
        ))}
      </div>
      <button type="submit" className="btn btn-secondary self-start" disabled={saving}>
        Add variant
      </button>
    </form>
  );
}
