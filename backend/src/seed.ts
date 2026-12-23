/**
 * Starting data. The first time the server starts, `seedShop` puts in the owner's settings, promo code
 * and tools. The sets, collections, bundles, customers, orders and reviews in the shop's src/data are
 * made up: they are for the tests and `npm run task demo`, because a real shop must not open with them.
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
import {
  orderSchema,
  type Bundle,
  type CartItem,
  type Collection,
  type Discount,
  type Order,
  type Product,
} from '@/lib/schemas';
import {
  allDiscounts,
  allProducts,
  insertBundle,
  insertDiscount,
  insertProduct,
  shopProducts,
  type AdminProduct,
  type Status,
} from './catalogue.ts';
import { one, run, tx, type Db } from './db.ts';
import { insertOrder } from './orders.ts';
import { insertReview } from './reviews.ts';
import { getSettings, saveSettings } from './settings.ts';

const DAY = 24 * 3_600_000;

interface Catalogue {
  products: AdminProduct[];
  collections: Collection[];
  bundles: Bundle[];
  discounts: Discount[];
}

const asAdmin = (product: Product, status: Status): AdminProduct => ({
  ...product,
  status,
  metaTitle: '',
  metaDescription: '',
});

/** The real shop: the owner adds the sets, and shows a tool once its price and stock are right. */
export const seedShop = (db: Db) =>
  fill(db, {
    products: products
      .filter((p) => p.category === 'tools')
      .map((p) => ({
        ...asAdmin(p, 'draft'),
        variants: p.variants.map((v) => ({ ...v, stock: 0 })),
      })),
    collections: [],
    bundles: [],
    discounts: discounts.filter((d) => d.code === 'VERAAH10'),
  });

/** The made-up catalogue, all of it on sale. */
export const seedCatalogue = (db: Db) =>
  fill(db, {
    products: products.map((p) => asAdmin(p, 'active')),
    collections,
    bundles,
    discounts,
  });

/** Fill a new database. Does nothing later, even when the admin has deleted every product. */
function fill(db: Db, { products, collections, bundles, discounts }: Catalogue): boolean {
  return tx(db, () => {
    if (one(db, 'SELECT 1 FROM settings')) return false;
    const { brand, policies, taxes } = storeConfig;
    saveSettings(db, {
      shipping: policies.shipping,
      returns: policies.returns,
      taxes,
      contact: brand,
    });
    products.forEach((product, i) => insertProduct(db, product, i));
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
