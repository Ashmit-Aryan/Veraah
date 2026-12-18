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

test.describe('FAQ and contact', () => {
  test('the FAQ opens on a category from the link, searches, and clears', async ({ page }) => {
    await open(page, '/faq/?category=returns');
    await expect(page.getByRole('button', { name: 'Returns', pressed: true })).toBeVisible();
    await expect(page.getByRole('status')).toContainText('4 questions');
    await expect(page.getByText('Can I return a set?')).toBeVisible();
    await expect(page.getByText('How do I find my size?')).toHaveCount(0);
    expect(await noSidewaysScroll(page)).toBe(true);

    await page.getByRole('button', { name: 'Care' }).click();
    await expect(page).toHaveURL(/category=care/);
    await expect(page.getByText('How should I store my set?')).toBeVisible();

    await page.getByRole('button', { name: 'All' }).click();
    await page.getByLabel('Search the FAQ').fill('refund');
    await expect(page).toHaveURL(/q=refund/);
    await expect(page.getByText('When will I get my refund?')).toBeVisible();

    await page.getByLabel('Search the FAQ').fill('zzzz');
    await expect(page.getByRole('heading', { name: 'No questions match that' })).toBeVisible();
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(page.getByRole('status')).toContainText('20 questions');
    await expect(page).not.toHaveURL(/q=|category=/);
  });

  test('a FAQ answer opens and reads, and the search survives a reload', async ({ page }) => {
    await open(page, '/faq/?q=glue');
    await expect(page.getByLabel('Search the FAQ')).toHaveValue('glue');
    await page.getByText('Should I use adhesive tabs or glue?').click();
    await expect(page.getByText('Brush-on glue lasts 7 to 14 days')).toBeVisible();
  });

  test('the contact form explains each mistake, then confirms the note', async ({ page }) => {
    await open(page, '/contact/');
    await page.getByRole('button', { name: 'Send note' }).click();
    await expect(page.getByText('Enter your full name')).toBeVisible();
    await expect(page.getByText('Enter a valid email address')).toBeVisible();
    await expect(page.getByLabel('Full name')).toBeFocused();
    expect(await noSidewaysScroll(page)).toBe(true);
    // The links in this sentence are separated from the words around them by spaces.
    await expect(page.getByText('Prefer email?').locator('..')).toContainText(
      'Write to care@veraah.in or message us on Instagram at @veraahh.',
    );

    await page.getByLabel('Full name').fill('Ananya Mehta');
    await page.getByLabel('Email').fill('ananya@example.com');
    await page.getByLabel(/Order number/).fill('12');
    await page.getByLabel('Message').fill('Where is my order please?');
    await page.getByRole('button', { name: 'Send note' }).click();
    await expect(page.getByText('Order numbers look like VRH-2048')).toBeVisible();

    await page.getByLabel(/Order number/).fill('VRH-2048');
    await page.getByRole('button', { name: 'Send note' }).click();
    await expect(page.getByRole('status')).toContainText('Note received');
    await expect(page.getByRole('status')).toContainText('ananya@example.com');
  });

  test('every internal link on the FAQ and contact pages resolves', async ({ page }) => {
    for (const url of ['/faq/', '/contact/']) {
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
    }
  });
});

test.describe('content pages', () => {
  test('the sizing guide shows the chart and adds the sizing kit to the bag', async ({ page }) => {
    await open(page, '/sizing-guide/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Find your fit');
    await expect(page.getByRole('table')).toContainText('18 mm'); // size 0
    await expect(page.getByRole('row')).toHaveCount(11); // header + sizes 0 to 9
    expect(await noSidewaysScroll(page)).toBe(true);

    const addKit = page.getByRole('button', { name: /^add sizing kit/i });
    await addKit.scrollIntoViewIfNeeded(); // the button wakes up once it is on screen
    await page.waitForFunction(
      () => !document.querySelector('astro-island[client="visible"][ssr]'),
    );
    await addKit.click();
    await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Sizing Kit');
    await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('₹199');
  });

  test('the apply guide lists twelve steps', async ({ page }) => {
    await open(page, '/guide/apply-and-remove/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Apply in minutes');
    await expect(
      page.getByRole('list').filter({ has: page.getByRole('heading', { level: 3 }) }),
    ).toHaveCount(2);
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(12);
    // The video placeholder is plain text, not an image, so screen readers read its words.
    await expect(page.getByRole('img', { name: /video placeholder/i })).toHaveCount(0);
    await expect(page.getByText('Coming soon')).toBeVisible();
    // The link in the opening sentence is separated from the words before it.
    await expect(page.getByText('Not sure of your size yet?')).toContainText(
      'Start with the sizing guide.',
    );
    expect(await noSidewaysScroll(page)).toBe(true);
  });

  test('a policy page has a contents list that jumps to its sections', async ({ page }) => {
    await open(page, '/policies/shipping-policy/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shipping policy');
    await expect(page.getByText('₹79').first()).toBeVisible(); // from the store config
    await expect(page.getByRole('link', { name: 'Contact us' }).last()).toHaveAttribute(
      'href',
      '/contact/',
    );
    await expect(page.getByRole('link', { name: 'All policies' })).toHaveAttribute(
      'href',
      '/policies/',
    );
    await page
      .getByRole('navigation', { name: 'On this page' })
      .getByRole('link', { name: 'Delivery times' })
      .click();
    await expect(page).toHaveURL(/#delivery-times$/);
    await expect(page.getByRole('heading', { name: 'Delivery times' })).toBeInViewport();
    expect(await noSidewaysScroll(page)).toBe(true);
  });

  test('the policies index and About render, and every internal link on them resolves', async ({
    page,
  }) => {
    for (const url of [
      '/policies/',
      '/about/',
      '/sizing-guide/',
      '/guide/apply-and-remove/',
      '/policies/returns-policy/',
      '/policies/privacy-policy/',
      '/policies/terms-of-service/',
    ]) {
      await open(page, url);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await noSidewaysScroll(page), url).toBe(true);
      const hrefs = await page
        .locator('a[href^="/"]:not([href^="//"])')
        .evaluateAll((links) => [
          ...new Set(links.map((a) => (a as HTMLAnchorElement).getAttribute('href')!)),
        ]);
      for (const href of hrefs) {
        const response = await page.request.get(href.split('#')[0] || '/');
        expect(response.status(), `${url} links to ${href}`).toBeLessThan(400);
      }
    }
  });
});
