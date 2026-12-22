import { afterEach, describe, expect, it, vi } from 'vitest';

const cartKey = 'veraah:cart:v1';

const seededCart = {
  items: [
    {
      key: 'evening-oxblood:variant-1',
      kind: 'variant' as const,
      productSlug: 'evening-oxblood',
      variantId: 'variant-1',
      name: 'Evening Oxblood Press-On Set',
      image: '/illustrations/wax-seal-rose.svg',
      unitPrice: 1499,
      qty: 2,
    },
  ],
  promoCode: null,
  discountLabel: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
    raw: map,
  };
}

function installWindow(seed: Record<string, string>) {
  const localStorage = makeStorage(seed);
  (globalThis as { window?: unknown }).window = {
    localStorage,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  return localStorage;
}

afterEach(() => {
  delete (globalThis as { window?: unknown }).window;
  vi.resetModules();
});

describe('persisted store hydration', () => {
  it('loads the persisted cart when hydrateStores runs after the store module', async () => {
    vi.resetModules();
    const storage = installWindow({ [cartKey]: JSON.stringify(seededCart) });
    const cart = await import('../src/stores/cart');
    const persist = await import('../src/stores/persist');

    expect(persist.storesHydrated()).toBe(false);
    expect(cart.cartCount.get()).toBe(0);

    persist.hydrateStores();
    expect(persist.storesHydrated()).toBe(true);
    expect(cart.cartCount.get()).toBe(2);
    expect(cart.cartSubtotal.get()).toBe(2998);
    expect(JSON.parse(storage.getItem(cartKey) ?? '{}').items[0].qty).toBe(2);

    cart.setQty('evening-oxblood:variant-1', 3);
    expect(JSON.parse(storage.getItem(cartKey) ?? '{}').items[0].qty).toBe(3);
  });

  it('hydrates a store module loaded after hydrateStores instead of overwriting it with initial state', async () => {
    vi.resetModules();
    const storage = installWindow({ [cartKey]: JSON.stringify(seededCart) });
    const persist = await import('../src/stores/persist');

    persist.hydrateStores();
    expect(persist.storesHydrated()).toBe(true);

    const cart = await import('../src/stores/cart');
    expect(cart.cartCount.get()).toBe(2);
    expect(cart.cartSubtotal.get()).toBe(2998);
    expect(JSON.parse(storage.getItem(cartKey) ?? '{}').items).toHaveLength(1);

    cart.setQty('evening-oxblood:variant-1', 1);
    const saved = JSON.parse(storage.getItem(cartKey) ?? '{}');
    expect(saved.items[0].qty).toBe(1);
  });

  it('removes what the demo kept: orders, names and addresses', async () => {
    vi.resetModules();
    const demo = ['mock-db:v1', 'mock-db:v1:unreadable', 'auth:v1', 'account:v1'];
    const storage = installWindow({
      [cartKey]: JSON.stringify(seededCart),
      ...Object.fromEntries(demo.map((name) => [`veraah:${name}`, 'Ananya'])),
    });
    (await import('../src/stores/persist')).hydrateStores();
    expect([...storage.raw.keys()]).toEqual([cartKey]);
  });

  it('keeps the in-memory fallback write when localStorage is unavailable', async () => {
    vi.resetModules();
    (globalThis as { window?: unknown }).window = {
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const persist = await import('../src/stores/persist');
    persist.hydrateStores();
    const cart = await import('../src/stores/cart');
    cart.addItem({
      key: 'swan-lake-pearl:variant-2',
      kind: 'variant',
      productSlug: 'swan-lake-pearl',
      variantId: 'variant-2',
      name: 'Swan Lake Pearl Press-On Set',
      image: '/illustrations/wax-seal-rose.svg',
      unitPrice: 1599,
      qty: 1,
    });
    expect(cart.cartCount.get()).toBe(1);
    expect(cart.cartSubtotal.get()).toBe(1599);
  });
});
