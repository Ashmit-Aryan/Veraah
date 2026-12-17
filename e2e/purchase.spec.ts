import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

/** Go to a page and wait until its client:load React islands are interactive. */
async function open(page: Page, url: string) {
  await page.goto(url);
  await page.waitForFunction(() => !document.querySelector('astro-island[client="load"][ssr]'));
}

async function addVelvetOxblood(page: Page) {
  await open(page, '/products/velvet-oxblood/');
  await page
    .getByRole('button', { name: /^add .*to bag$/i })
    .first()
    .click();
  await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Velvet Oxblood');
}

async function fillAddress(page: Page) {
  await page.getByLabel('Email').fill('ananya@example.com');
  await page.getByLabel('Mobile number').fill('9876543210');
  await page.getByLabel('First name').fill('Ananya');
  await page.getByLabel('Last name').fill('Mehta');
  await page.getByLabel('Street address').fill('14B Pali Hill Residences');
  await page.getByLabel('City').fill('Mumbai');
  await page.getByLabel('State').selectOption('Maharashtra');
  await page.getByLabel('PIN code').fill('400050');
}

const noSidewaysScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('buy a set: product → bag → cart → promo → checkout (UPI) → confirmation', async ({
  page,
}) => {
  await addVelvetOxblood(page);

  await open(page, '/cart/');
  await expect(page.getByRole('heading', { name: 'Your bag' })).toBeVisible();
  await expect(page.getByText('₹1,378')).toBeVisible(); // ₹1,299 + ₹79 shipping

  await page.getByLabel('Promo code').fill('nope');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('alert')).toContainText('isn’t a valid code');
  await page.getByLabel('Promo code').fill('veraah10');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('−₹130')).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);

  await open(page, '/checkout/');
  await expect(page.getByRole('button', { name: /place order — ₹1,248/i })).toBeVisible(); // promo survives navigation
  await page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();
  await expect(page.getByText('Enter a valid email address')).toBeVisible(); // validation, no order yet
  expect(await noSidewaysScroll(page)).toBe(true);

  await fillAddress(page);
  await page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();

  await expect(page).toHaveURL(/\/order-confirmation\/$/);
  await expect(page.getByRole('heading', { name: 'Thank you, Ananya' })).toBeVisible();
  await expect(page.getByText(/Order #VRH-\d{4}/)).toBeVisible();
  await expect(page.getByText('₹1,248')).toBeVisible(); // 1,299 − 130 + 79
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Thank you, Ananya' })).toBeVisible();

  await open(page, '/cart/'); // the bag was cleared by the order
  await expect(page.getByText('Your jewel box is empty')).toBeVisible();
});

test('a declined card shows Retry, never stores the card, and a new card succeeds', async ({
  page,
}) => {
  await addVelvetOxblood(page);
  await open(page, '/checkout/');
  await fillAddress(page);
  await page.getByRole('radio', { name: /credit \/ debit/i }).check();
  await page.getByLabel('Card number').fill('4000 0000 0000 0002');
  await page.getByLabel('Expiry').fill('12/39');
  await page.getByLabel('CVC').fill('123');
  await page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();

  await expect(page.getByRole('alert').filter({ hasText: 'declined' })).toBeVisible();
  // The card number must not be kept anywhere the browser can read it back.
  const stored = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]),
  );
  expect(stored).not.toContain('4000');

  await page.getByLabel('Card number').fill('4242 4242 4242 4242');
  await page.getByRole('button', { name: 'Retry payment' }).click();
  await expect(page).toHaveURL(/\/order-confirmation\/$/);
  await expect(page.getByText('Card ending 4242')).toBeVisible();
});

test('cash on delivery with express shipping adds ₹149 and ₹50', async ({ page }) => {
  await addVelvetOxblood(page);
  await open(page, '/checkout/');
  await page.getByRole('radio', { name: /express/i }).check();
  await page.getByRole('radio', { name: /cash on delivery/i }).check();
  await expect(page.getByRole('button', { name: /place order — ₹1,498/i })).toBeVisible(); // 1,299 + 149 + 50
});

test('search finds sets, sorts, and shows an empty state', async ({ page }) => {
  await open(page, '/search/');
  await page.getByLabel('Search the catalog').fill('oxblood');
  await expect(page).toHaveURL(/q=oxblood/);
  await expect(page.getByRole('status')).toContainText('4 results');
  await page.getByLabel('Sort by').selectOption('price-asc');
  await expect(page.locator('article h3').first()).toHaveText('Rose Wax French');
  await page.getByLabel('Search the catalog').fill('zzzz');
  await expect(page.getByText('No sets found')).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);
});

test('empty cart, checkout and confirmation pages are friendly', async ({ page }) => {
  await open(page, '/cart/');
  await expect(page.getByText('Your jewel box is empty')).toBeVisible();
  await open(page, '/checkout/');
  await expect(page.getByRole('heading', { name: 'Your bag is empty' })).toBeVisible();
  await open(page, '/order-confirmation/');
  await expect(page.getByRole('heading', { name: 'No recent order' })).toBeVisible();
});

test('a promo that stops applying can be removed, and a pasted PIN keeps its digits', async ({
  page,
}) => {
  await addVelvetOxblood(page);
  await open(page, '/cart/');
  await page.getByRole('button', { name: 'Increase quantity for Velvet Oxblood' }).click(); // ₹2,598
  await page.getByLabel('Promo code').fill('velvet250');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('−₹250')).toBeVisible();

  await page.getByRole('button', { name: 'Decrease quantity for Velvet Oxblood' }).click(); // ₹1,299, below the ₹1,999 minimum
  await expect(page.getByRole('alert').filter({ hasText: 'minimum order' })).toBeVisible();
  await expect(page.getByLabel('Promo code')).toBeVisible(); // a different code can be typed straight away
  await page.getByRole('button', { name: 'Remove VELVET250' }).click();
  await expect(page.getByLabel('Promo code')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);

  await page.getByLabel('Estimate delivery by PIN code').fill('400 050');
  await expect(page.getByLabel('Estimate delivery by PIN code')).toHaveValue('400050');
});

test('clearing the search box leaves no empty ?q= in the URL', async ({ page }) => {
  await open(page, '/search/?q=pearl');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page).toHaveURL(/\/search\/$/);
});

test('a stale bag price is corrected at checkout instead of being charged silently', async ({
  page,
}) => {
  await addVelvetOxblood(page);
  await page.evaluate(() => {
    const cart = JSON.parse(localStorage.getItem('veraah:cart:v1')!);
    cart.items[0].unitPrice = 1; // as if the price had changed since it was added
    localStorage.setItem('veraah:cart:v1', JSON.stringify(cart));
  });
  await open(page, '/checkout/');
  await fillAddress(page);
  await page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();

  await expect(
    page.getByRole('alert').filter({ hasText: 'prices in your bag have changed' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/checkout\/$/);
  await expect(page.getByRole('alert')).toContainText(
    'Velvet Oxblood · Almond · Medium · Size XS: ₹1 → ₹1,299',
  );
  // The shopper is told prices changed, not the generic failure text.
  await expect(page.getByRole('alert')).not.toContainText('Something went wrong');
  await expect(
    page.getByRole('button', { name: 'Accept new prices and place order' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /place order — ₹1,378/i })).toBeVisible(); // real price
});

test('the confirmation page forgets an order after an hour', async ({ page }) => {
  await addVelvetOxblood(page);
  await open(page, '/checkout/');
  await fillAddress(page);
  await page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();
  await expect(page).toHaveURL(/\/order-confirmation\/$/);

  await page.evaluate(() => {
    const order = JSON.parse(localStorage.getItem('veraah:last-order:v1')!);
    order.createdAt = new Date(Date.now() - 2 * 3_600_000).toISOString();
    localStorage.setItem('veraah:last-order:v1', JSON.stringify(order));
  });
  await open(page, '/order-confirmation/');
  await expect(page.getByRole('heading', { name: 'No recent order' })).toBeVisible();
  await expect(page.getByText('Ananya')).toHaveCount(0);
  const stored = await page.evaluate(() => localStorage.getItem('veraah:last-order:v1'));
  expect(JSON.parse(stored ?? 'null')).toBeNull(); // removed, or stored as null
});

test('the PIN result stays when a non-digit is typed, and a pasted +91 number keeps its digits', async ({
  page,
}) => {
  await addVelvetOxblood(page);
  await open(page, '/cart/');
  const pin = page.getByLabel('Estimate delivery by PIN code');
  await pin.fill('400050');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText(/Delivers in/)).toBeVisible();
  await pin.press('x'); // not a digit: the PIN is unchanged
  await expect(page.getByText(/Delivers in/)).toBeVisible();
  await pin.press('Backspace'); // a different PIN: the old result goes
  await expect(page.getByText(/Delivers in/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Check' })).toBeEnabled();

  await open(page, '/checkout/');
  await page.getByLabel('Mobile number').fill('+91 98765 43210');
  await expect(page.getByLabel('Mobile number')).toHaveValue('9876543210');
});

test('a sold-out line offers "Review your bag" instead of a Retry that cannot work', async ({
  page,
}) => {
  await addVelvetOxblood(page);
  await page.evaluate(() => {
    const cart = JSON.parse(localStorage.getItem('veraah:cart:v1')!);
    cart.items[0].variantId = 'set-velvet-oxblood:coffin:long:XS'; // a variant that is sold out
    localStorage.setItem('veraah:cart:v1', JSON.stringify(cart));
  });
  await open(page, '/checkout/');
  await fillAddress(page);
  await page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();

  await expect(page.getByRole('alert').filter({ hasText: 'sold out' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Review your bag' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Retry payment' })).toHaveCount(0);
});

test('"Reset demo orders" in the footer forgets orders really placed on this device', async ({
  page,
}) => {
  const placeOrder = async () => {
    await addVelvetOxblood(page);
    await open(page, '/checkout/');
    await fillAddress(page);
    await page
      .getByRole('button', { name: /place order/i })
      .last()
      .click();
    await expect(page).toHaveURL(/\/order-confirmation\/$/);
  };
  const savedOrderCount = () =>
    page.evaluate(
      () => JSON.parse(localStorage.getItem('veraah:mock-db:v1') ?? '{"orders":[]}').orders.length,
    );

  await placeOrder();
  await expect(page.getByText('Order #VRH-2049')).toBeVisible();
  expect(await savedOrderCount()).toBe(1);

  await open(page, '/');
  await Promise.all([
    page.waitForEvent('load'), // the button reloads the page
    page.getByRole('button', { name: 'Reset demo orders' }).click(),
  ]);
  expect(await savedOrderCount()).toBe(0);
  await open(page, '/order-confirmation/');
  await expect(page.getByRole('heading', { name: 'No recent order' })).toBeVisible();

  // Numbering starts over, so the first order was really forgotten.
  await placeOrder();
  await expect(page.getByText('Order #VRH-2049')).toBeVisible();
});

test.describe('account', () => {
  const signInAs = async (page: Page, email = 'ananya@example.com') => {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('longenough');
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
  };
  const buyOneSet = async (page: Page, email = 'ananya@example.com') => {
    await addVelvetOxblood(page);
    await open(page, '/checkout/');
    await fillAddress(page);
    await page.getByLabel('Email').fill(email);
    await page
      .getByRole('button', { name: /place order/i })
      .last()
      .click();
    await expect(page).toHaveURL(/\/order-confirmation\/$/);
  };

  test('a signed-out visit goes to sign in and comes back afterwards', async ({ page }) => {
    await open(page, '/account/orders/');
    await expect(page).toHaveURL(/\/account\/login\/\?redirect=%2Faccount%2Forders%2F/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome back.');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/orders\/$/);
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
  });

  test('a ?redirect= that points off the site is ignored', async ({ page }) => {
    await open(page, '/account/login/?redirect=//evil.example/steal');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/$/);
    expect(new URL(page.url()).hostname).not.toContain('evil');
  });

  test('sign-in explains each mistake, and sign-up checks the passwords match', async ({
    page,
  }) => {
    await open(page, '/account/login/');
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByText('Password must be at least 8 characters')).toBeVisible();
    await expect(page.getByLabel('Email')).toBeFocused();
    expect(await noSidewaysScroll(page)).toBe(true);

    await page.getByRole('button', { name: 'Create account', exact: true }).first().click();
    await page.getByLabel('Full name').fill('Ananya Mehta');
    await page.getByLabel('Email').fill('ananya@example.com');
    await page.getByLabel('Password', { exact: true }).fill('longenough');
    await page.getByLabel('Confirm password').fill('different1');
    await page.getByRole('button', { name: 'Create account', exact: true }).last().click();
    await expect(page.getByText('Passwords do not match')).toBeVisible();

    await page.getByLabel('Confirm password').fill('longenough');
    await page.getByRole('button', { name: 'Create account', exact: true }).last().click();
    await expect(page).toHaveURL(/\/account\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome back, Ananya');
  });

  test('reset password shows "Check your inbox"', async ({ page }) => {
    await open(page, '/account/login/?mode=reset');
    await page.getByLabel('Email').fill('ananya@example.com');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('status')).toContainText('Check your inbox');
    await expect(page.getByRole('status')).toContainText('ananya@example.com');
  });

  test('signing out goes home and locks the account pages again', async ({ page }) => {
    await open(page, '/account/login/');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/$/);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await open(page, '/account/');
    await expect(page).toHaveURL(/\/account\/login\//);
  });

  test('order history shows the order with an invoice, a reorder and a return link', async ({
    page,
  }) => {
    await buyOneSet(page);
    await open(page, '/account/login/?redirect=/account/orders/');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/orders\/$/);

    const detail = page.getByRole('article');
    await expect(detail.getByRole('heading', { name: 'Order VRH-2049' })).toBeVisible();
    await expect(detail).toContainText('Velvet Oxblood');
    await expect(detail).toContainText('₹1,378');
    await expect(detail).toContainText('14B Pali Hill Residences');
    await expect(detail).toContainText('Order placed');
    expect(await noSidewaysScroll(page)).toBe(true);

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      detail.getByRole('button', { name: 'Download invoice' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('Veraah-invoice-INV-2049.html');
    const invoice = await readFile((await download.path())!, 'utf8');
    expect(invoice).toContain('VRH-2049');
    expect(invoice).toContain('₹1,378');

    await expect(detail.getByRole('link', { name: 'Request a return' })).toHaveAttribute(
      'href',
      '/contact/',
    );
    await detail.getByRole('button', { name: 'Reorder' }).click();
    await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Velvet Oxblood');

    await open(page, '/account/');
    await expect(page.getByText(/1 order\. Latest: VRH-2049/)).toBeVisible();
  });

  test('orders placed with another email are not shown', async ({ page }) => {
    await buyOneSet(page, 'someone.else@example.com');
    await open(page, '/account/login/?redirect=/account/orders/');
    await signInAs(page, 'ananya@example.com');
    await expect(page.getByRole('heading', { name: 'No orders yet' })).toBeVisible();
    await expect(page.getByText('VRH-2049')).toHaveCount(0);
  });

  test('every internal link on the account pages resolves', async ({ page }) => {
    const checkLinks = async (url: string) => {
      await open(page, url);
      const hrefs = await page
        .locator('a[href^="/"]:not([href^="//"])')
        .evaluateAll((links) => [
          ...new Set(links.map((a) => (a as HTMLAnchorElement).getAttribute('href')!)),
        ]);
      for (const href of hrefs) {
        const response = await page.request.get(href.split('#')[0] || '/');
        expect(response.status(), `${url} links to ${href}`).toBeLessThan(400);
      }
    };

    await checkLinks('/account/login/?mode=signup'); // signed out: the form is shown
    await open(page, '/account/login/');
    await signInAs(page);
    await expect(page).toHaveURL(/\/account\/$/);
    for (const url of ['/account/', '/account/orders/']) await checkLinks(url);
  });
});
