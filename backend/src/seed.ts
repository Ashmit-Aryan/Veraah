/**
 * Starting data, copied from the shop's src/data. The catalogue goes in by itself the first time the
 * server starts; the demo customers, orders and reviews only when asked for (`npm run task demo`),
 * because a real shop must not open with made-up ones.
 */
import { demoCustomRequests, demoOrderSeeds, demoPendingReviews } from '@/data/admin';
import { bundles } from '@/data/bundles';
import { collections } from '@/data/collections';
import { discounts } from '@/data/discounts';
import { products } from '@/data/products';
import { reviews } from '@/data/reviews';
import { storeConfig } from '@/data/store-config';
import { datedDemoOrder, timelineFor } from '@/lib/admin';
import { toIsoDate } from '@/lib/format';
import { calculateTotals } from '@/lib/pricing';
import { getAddToBagData } from '@/lib/product-card';
import { orderSchema, type CartItem, type Order } from '@/lib/schemas';
import {
  allDiscounts,
  allProducts,
  insertBundle,
  insertDiscount,
  insertProduct,
  shopProducts,
} from './catalogue.ts';
import { one, run, tx, type Db } from './db.ts';
import { insertOrder } from './orders.ts';
import { insertReview } from './reviews.ts';
import { getSettings, saveSettings } from './settings.ts';

const DAY = 24 * 3_600_000;

/** Fill a new database. Does nothing later, even when the admin has deleted every product. */
export function seedCatalogue(db: Db): boolean {
  return tx(db, () => {
    if (one(db, 'SELECT 1 FROM settings')) return false;
    const { brand, policies, taxes } = storeConfig;
    saveSettings(db, {
      shipping: policies.shipping,
      returns: policies.returns,
      taxes,
      contact: brand,
    });
    products.forEach((product, i) =>
      insertProduct(db, { ...product, status: 'active', metaTitle: '', metaDescription: '' }, i),
    );
    collections.forEach((collection, i) =>
      run(
        db,
        'INSERT INTO collections (slug, position, data) VALUES (?, ?, ?)',
        collection.slug,
        i,
        JSON.stringify(collection),
      ),
    );
    bundles.forEach(({ slug, price, name, description, image, items }, i) =>
      insertBundle(
        db,
        { slug, price, status: 'active', data: { name, description, image } },
        items,
        i,
      ),
    );
    // Listed newest first, so the last one in is the first one shown.
    discounts.toReversed().forEach((discount) => insertDiscount(db, discount));
    return true;
  });
}

/** Made-up orders, reviews and requests, for trying out the admin. Never on the live site. */
export function seedDemo(db: Db, now = new Date()): void {
  tx(db, () => {
    if (one(db, 'SELECT 1 FROM orders') || one(db, 'SELECT 1 FROM reviews')) {
      throw new Error(
        'This database already has orders or reviews; demo data only goes in a new one.',
      );
    }
    const catalogue = shopProducts(db);
    const rules = { discounts: allDiscounts(db), shipping: getSettings(db).shipping };

    for (const seed of demoOrderSeeds) {
      const items: CartItem[] = seed.items.map(({ productSlug, qty }) => {
        const product = catalogue.find((p) => p.slug === productSlug)!;
        const data = getAddToBagData(product);
        return { ...data, key: data.variantId, kind: 'variant', qty };
      });
      const { subtotal, discount, shipping, codFee, total } = calculateTotals({
        items,
        shippingMethod: seed.shippingMethod,
        paymentMethod: seed.paymentMethod,
        rules,
      });
      const { firstName, lastName, email, phone } = seed.customer;
      const order: Order = datedDemoOrder(
        {
          id: seed.id,
          daysAgo: seed.daysAgo,
          createdAt: now.toISOString(),
          status: seed.status,
          paymentStatus:
            seed.status === 'refunded'
              ? 'refunded'
              : seed.paymentMethod === 'cod' && seed.status !== 'delivered'
                ? 'pending'
                : 'paid',
          paymentLabel: seed.paymentLabel,
          customer: { name: `${firstName} ${lastName}`, email, phone, city: seed.address.city },
          shippingAddress: { ...seed.address, firstName, lastName, phone },
          shippingMethod: seed.shippingMethod,
          items,
          subtotal,
          discount,
          shipping,
          codFee,
          total,
          etaLabel: 'Demo order',
          tracking: seed.tracking,
          timeline: timelineFor(seed.status),
          invoiceNumber: seed.id.replace('VRH', 'INV'),
        },
        now,
      );
      insertOrder(db, orderSchema.parse(order), {
        paymentMethod: seed.paymentMethod,
        holdsStock: false, // stock was never taken for these
      });
    }

    const productId = new Map(allProducts(db).map((p) => [p.slug, p.id]));
    for (const review of [...demoPendingReviews, ...reviews]) {
      insertReview(db, productId.get(review.productSlug)!, review);
    }

    for (const { id, daysAgo, eventInDays, ...request } of demoCustomRequests) {
      const eventDate =
        eventInDays === undefined
          ? undefined
          : toIsoDate(new Date(now.getTime() + eventInDays * DAY));
      run(
        db,
        "INSERT INTO custom_requests (id, created_at, status, data) VALUES (?, ?, 'new', ?)",
        id,
        new Date(now.getTime() - daysAgo * DAY).toISOString(),
        JSON.stringify({ ...request, eventDate }),
      );
    }
  });
}
