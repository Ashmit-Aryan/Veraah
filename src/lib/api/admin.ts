/** Demo admin data (milestone i): demo orders (priced from the catalogue), requests, reviews, codes. */
import { demoCustomRequests, demoOrderSeeds, demoPendingReviews } from '@/data/admin';
import { discounts } from '@/data/discounts';
import { reviews } from '@/data/reviews';
import { timelineFor } from '@/lib/admin';
import { getAddToBagData } from '@/lib/product-card';
import { calculateTotals } from '@/lib/pricing';
import type { CartItem, Order } from '@/lib/schemas';
import { getProduct } from './catalog';
import { getSettings } from './settings';

/** A demo order whose date is set in the browser: `createdAt` becomes "now minus daysAgo". */
export type AdminDemoOrder = Order & { daysAgo: number };

export async function getAdminDemoOrders(): Promise<AdminDemoOrder[]> {
  return Promise.all(
    demoOrderSeeds.map(async (seed) => {
      const items: CartItem[] = await Promise.all(
        seed.items.map(async ({ productSlug, qty }) => {
          const product = await getProduct(productSlug);
          if (!product) throw new Error(`Admin demo order ${seed.id}: no product ${productSlug}`);
          const { variantId, name, image, optionsLabel, unitPrice } = getAddToBagData(product);
          return {
            key: variantId,
            kind: 'variant' as const,
            productSlug,
            variantId,
            name,
            optionsLabel,
            image,
            unitPrice,
            qty,
          };
        }),
      );
      const totals = calculateTotals({
        items,
        promoCode: null,
        shippingMethod: seed.shippingMethod,
        paymentMethod: seed.paymentMethod,
        rules: { discounts, shipping: (await getSettings()).shipping },
      });
      const { firstName, lastName, email, phone } = seed.customer;
      const paymentStatus =
        seed.status === 'refunded'
          ? ('refunded' as const)
          : seed.paymentMethod === 'cod' && seed.status !== 'delivered'
            ? ('pending' as const)
            : ('paid' as const);
      return {
        id: seed.id,
        daysAgo: seed.daysAgo,
        createdAt: new Date(0).toISOString(), // replaced in the browser
        status: seed.status,
        paymentStatus,
        paymentLabel: seed.paymentLabel,
        customer: { name: `${firstName} ${lastName}`, email, phone, city: seed.address.city },
        shippingAddress: { firstName, lastName, phone, ...seed.address },
        shippingMethod: seed.shippingMethod,
        items,
        subtotal: totals.subtotal,
        discount: totals.discount,
        shipping: totals.shipping,
        codFee: totals.codFee,
        total: totals.total,
        etaLabel: seed.shippingMethod === 'express' ? 'Express delivery' : 'Standard delivery',
        tracking: seed.tracking,
        timeline: timelineFor(seed.status),
        invoiceNumber: `INV-${seed.id.slice(4)}`,
      };
    }),
  );
}

export type { DemoCustomRequest } from '@/data/admin';

export const getAdminCustomRequests = async () => demoCustomRequests;

/** Every review, whatever its status, plus the demo ones waiting for moderation; newest first. */
export const getAdminReviews = async () =>
  [...demoPendingReviews, ...reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export const getAdminDiscounts = async () => discounts;
