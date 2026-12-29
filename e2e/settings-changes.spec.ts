import { expect, test } from '@playwright/test';
import { ADMIN, BACKEND } from '../playwright.config';
import { addVelvetOxblood, open } from './helpers';

test('a changed setting shows everywhere on the next visit, with no restart', async ({
  page,
  playwright,
}) => {
  await addVelvetOxblood(page); // the bag holds one set of ₹1,299
  const admin = await playwright.request.newContext({ baseURL: BACKEND });
  await admin.post('/auth/sign-in', { data: ADMIN });
  const before = await (await admin.get('/settings')).json();
  const save = async (settings: object) =>
    expect((await admin.put('/admin/settings', { data: settings })).status()).toBe(200);

  await save({
    ...before,
    shipping: { ...before.shipping, freeShippingThreshold: 2345, standardFee: 121 },
    returns: { ...before.returns, cancelWindowHours: 11 },
    contact: { ...before.contact, supportEmail: 'hello@example.com', instagramHandle: '@newname' },
    seller: { name: 'Test Owner', address: '1 Test Lane, Pune', phone: '+91 98765 43210' },
    announcement: { show: true, messages: [] },
  });
  try {
    for (const [path, ...texts] of [
      ['/', 'above ₹2,345', '@newname'],
      ['/products/velvet-oxblood/', 'above ₹2,345'],
      ['/policies/shipping-policy/', '₹121', '₹2,345 or more'],
      ['/policies/returns-policy/', 'within 11 hours'],
      ['/faq/', '₹121', '₹2,345 or more', 'within 11 hours'],
      ['/returns/', 'within 11 hours'],
      ['/contact/', 'hello@example.com', '@newname', 'href="tel:+919876543210"'],
      ['/about/', 'Sold by Test Owner · 1 Test Lane, Pune · +91 98765 43210'],
      ['/policies/terms-of-service/', 'run by Test Owner, 1 Test Lane, Pune'],
      ['/policies/privacy-policy/', 'Test Owner handles complaints'],
      ['/nope/', '@newname'],
    ])
      for (const text of texts) expect(await (await page.request.get(path)).text()).toContain(text);

    await open(page, '/cart/');
    await expect(page.getByRole('main')).toContainText('₹1,046'); // 2,345 less the 1,299 in the bag
    await page.getByRole('button', { name: /^open shopping bag/i }).click();
    await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('₹1,046');
    await open(page, '/checkout/');
    await expect(page.getByRole('button', { name: /place order — ₹1,420/i })).toBeVisible();
  } finally {
    await save(before);
  }
});
