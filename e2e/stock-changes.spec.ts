import { expect, test } from '@playwright/test';
import { ADMIN, BACKEND } from '../playwright.config';
import { fillAddress, open, placeOrder } from './helpers';

test('two shoppers want the last one: one gets it, the other sees it is sold out', async ({
  browser,
  playwright,
}) => {
  const admin = await playwright.request.newContext({ baseURL: BACKEND });
  await admin.post('/auth/sign-in', { data: ADMIN });
  const kit = (await (await admin.get('/products/sizing-kit')).json()).variants[0];
  const stock = (count: number) =>
    admin.post(`/admin/stock/${kit.id}`, { data: { stock: count } }).then((r) => r.status());
  expect(await stock(1)).toBe(200);

  try {
    const [first, second] = await Promise.all(
      [1, 2].map(async () => {
        const page = await (await browser.newContext()).newPage(); // its own bag, like another computer
        await open(page, '/products/sizing-kit/');
        await page
          .getByRole('button', { name: /^add to bag\b.*sizing kit$/i })
          .first()
          .click();
        await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Sizing Kit');
        await open(page, '/checkout/');
        await fillAddress(page);
        return page;
      }),
    );
    await placeOrder(first!);
    await second!
      .getByRole('button', { name: /place order/i })
      .last()
      .click();
    await expect(second!.getByRole('alert').filter({ hasText: /sold out/i })).toBeVisible();
    await expect(second!).toHaveURL(/\/checkout\/$/);
  } finally {
    await stock(kit.stock);
  }
});
