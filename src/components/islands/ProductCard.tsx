/**
 * ProductCard (React parity component) — same markup and behaviour as
 * ProductCard.astro, for use inside client-side catalogs / search / wishlist
 * islands where Astro components cannot render.
 */
import { formatINR } from '@/lib/format';
import {
  CARD_TAG_CLASSES,
  CARD_TAG_LABELS,
  formatVariantOptions,
  getAddToBagData,
  getCardMeta,
  getCardTag,
  getDefaultVariant,
  type ProductCardProps,
} from '@/lib/product-card';
import AddToBagButton from './AddToBagButton';
import WishlistButton from './WishlistButton';

export default function ProductCard({
  product,
  priority = false,
  headingLevel = 'h3',
  class: className = '',
}: ProductCardProps) {
  const Heading = headingLevel;
  const primary = product.images[0];
  const secondary = product.images[1];
  const tag = getCardTag(product);
  const meta = getCardMeta(product);
  const variant = getDefaultVariant(product);
  const addData = getAddToBagData(product);
  const href = `/products/${product.slug}/`;

  return (
    <article
      className={`group flex h-full flex-col rounded-md border border-blush-mauve bg-ivory p-md ${className}`.trim()}
    >
      <div className="relative">
        <a
          href={href}
          className="block overflow-hidden rounded-xs border border-blush-mauve bg-blush-mauve"
        >
          <div className="relative aspect-[4/5] w-full overflow-hidden">
            {primary && (
              <img
                src={primary.src}
                alt={primary.alt}
                width="800"
                height="1000"
                loading={priority ? 'eager' : 'lazy'}
                fetchPriority={priority ? 'high' : 'auto'}
                decoding="async"
                className={`h-full w-full object-cover transition-[transform,opacity] duration-300 ease-brand group-hover:scale-[1.04] ${
                  secondary ? 'group-hover:opacity-0' : ''
                }`}
              />
            )}
            {secondary && (
              <img
                src={secondary.src}
                alt=""
                aria-hidden="true"
                width="800"
                height="1000"
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-300 ease-brand group-hover:opacity-100"
              />
            )}
          </div>
        </a>
        {tag && (
          <span className={`absolute top-sm left-sm ${CARD_TAG_CLASSES[tag]}`}>
            {CARD_TAG_LABELS[tag]}
          </span>
        )}
        <WishlistButton
          slug={product.slug}
          name={product.name}
          className="absolute top-sm right-sm border border-blush-mauve bg-ivory/95"
        />
      </div>

      <div className="flex flex-1 flex-col gap-xs pt-md">
        <p className="font-body text-small text-charcoal-muted">{meta}</p>
        <Heading className="font-body text-[0.9375rem] leading-snug font-medium text-charcoal">
          <a
            href={href}
            className="inline-flex min-h-[44px] items-center rounded-xs transition-colors duration-200 ease-brand hover:text-burgundy"
          >
            {product.name}
          </a>
        </Heading>
        <div className="flex flex-wrap items-baseline gap-sm">
          <span className="font-body text-body font-medium text-burgundy tabular-nums">
            {formatINR(variant.price)}
          </span>
          {variant.compareAtPrice && variant.compareAtPrice > variant.price && (
            <span className="font-body text-small text-charcoal-muted tabular-nums">
              <span className="sr-only">Original price </span>
              <span className="line-through">{formatINR(variant.compareAtPrice)}</span>
            </span>
          )}
        </div>
      </div>

      <div className="mt-md">
        <AddToBagButton
          productSlug={addData.productSlug}
          variantId={addData.variantId}
          sku={addData.sku}
          name={addData.name}
          image={addData.image}
          optionsLabel={formatVariantOptions(variant)}
          unitPrice={addData.unitPrice}
          compareAtPrice={addData.compareAtPrice}
          stock={addData.stock}
        />
      </div>
    </article>
  );
}
