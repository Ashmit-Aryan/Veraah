import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { BACKEND } from '../playwright.config';
import {
  addVelvetOxblood,
  buyOneSet,
  emailsTo,
  fillAddress,
  newEmail,
  noSidewaysScroll,
  open,
  placeOrder,
  settled,
  smallTargets,
} from './helpers';

test('a chosen option doesn’t look sold out', async ({ page }) => {
  await open(page, '/products/velvet-oxblood/');
  const chosen = page.getByRole('main').getByRole('button', { name: 'Almond', pressed: true });
  await expect(chosen).toHaveCSS('text-decoration-line', 'none');
});

test('buy a set: product → bag → cart → promo → checkout (UPI) → confirmation', async ({
  page,
}) => {
  await addVelvetOxblood(page);

  await open(page, '/cart/');
  await expect(page.getByRole('heading', { name: 'Your bag' })).toBeVisible();
  // ₹1,299 + ₹100 delivery
  await expect(page.getByRole('definition').filter({ hasText: '₹1,399' })).toBeVisible();

  await page.getByLabel('Promo code').fill('nope');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('alert')).toContainText('isn’t a valid code');
  await page.getByLabel('Promo code').fill('veraah10');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('−₹130')).toBeVisible();
  expect(await noSidewaysScroll(page)).toBe(true);

  await open(page, '/checkout/');
  await expect(page.getByRole('button', { name: /place order — ₹1,269/i })).toBeVisible(); // promo survives navigation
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
  await expect(page.getByText('₹1,269')).toBeVisible(); // 1,299 − 130 + 100
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Thank you, Ananya' })).toBeVisible();

  await open(page, '/cart/'); // the bag was cleared by the order
  await expect(page.getByRole('heading', { name: 'Girl, where are the nails?' })).toBeVisible();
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

test('a set in the size Custom: ten finger sizes, the same price, and they reach the order', async ({
  page,
}) => {
  await open(page, '/products/velvet-oxblood/');
  await page.getByRole('main').getByRole('button', { name: 'Custom', exact: true }).click();
  const add = page.getByRole('main').getByRole('button', { name: /^add to bag/i });
  await add.first().click();
  await expect(page.getByRole('alert')).toContainText('Choose a size for all ten fingers');
  await expect(page.getByLabel('Thumb, left hand')).toBeFocused();
  for (const hand of ['left', 'right']) {
    for (const [i, finger] of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'].entries()) {
      await page.getByLabel(`${finger}, ${hand} hand`).selectOption(String(i + 1));
    }
  }
  expect(await noSidewaysScroll(page)).toBe(true);
  await add.first().click();
  const bag = page.getByRole('dialog', { name: 'Your bag' });
  await expect(bag).toContainText('left 1-2-3-4-5, right 1-2-3-4-5');
  await expect(bag).toContainText('₹1,299');
  await open(page, '/checkout/');
  await fillAddress(page);
  await placeOrder(page);
  await expect(page.getByText('left 1-2-3-4-5, right 1-2-3-4-5')).toBeVisible();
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
  await expect(
    page.getByRole('main').getByRole('link', { name: 'Bundles', exact: true }),
  ).toHaveAttribute('href', '/bundles/'); // bundles are not searched
  expect(await noSidewaysScroll(page)).toBe(true);
});

test('a guest opens the bill from the last page and from the email, and prints one clean page', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = newEmail();
  const number = await buyOneSet(page, email);
  await page.getByRole('link', { name: 'Download bill' }).click();
  const bill = page.getByRole('article');
  for (const text of [
    'Bill (cash memo)',
    `No. ${number.replace('VRH', 'INV')}`,
    'care@veraah.in', // who sold it
    'Ananya Mehta',
    '14B Pali Hill Residences',
    'Velvet Oxblood',
    '₹1,299',
    '₹1,399',
    'Paid',
  ]) {
    await expect(bill).toContainText(text);
  }
  await expect(bill).toContainText(/\d{1,2} \w+ \d{4}, \d{1,2}:\d\d [ap]m/);
  await expect(bill).not.toContainText(/invoice/i); // it shows no tax
  expect(await noSidewaysScroll(page)).toBe(true);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);

  await page.evaluate(() => {
    window.print = () => (document.title = 'printing');
  });
  await page.getByRole('button', { name: 'Print or save as PDF' }).click();
  await expect(page).toHaveTitle('printing');
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('contentinfo')).toHaveCount(0);
  const pdf = (await page.pdf({ format: 'A4' })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);

  const [letter] = await emailsTo(page.request, email);
  const link = letter!.body.match(/\/bill\/#\w+/)![0];
  const elsewhere = await (await browser.newContext({ baseURL })).newPage();
  await open(elsewhere, link);
  await expect(elsewhere.getByRole('article')).toContainText('14B Pali Hill Residences');
  await elsewhere.goto('about:blank'); // only a new hash would not load the page again
  await open(elsewhere, `/bill/#${'a'.repeat(32)}`);
  await expect(elsewhere.getByRole('alert')).toContainText('couldn’t find this order');
  await elsewhere.context().close();
});

test('trying again after the answer was lost buys once', async ({ page }) => {
  const email = newEmail();
  await addVelvetOxblood(page);
  await open(page, '/checkout/');
  await fillAddress(page, email);
  let lost = false;
  await page.route(`${BACKEND}/orders`, async (route) => {
    if (route.request().method() !== 'POST' || lost) return route.continue();
    lost = true;
    await route.fetch(); // the order is placed...
    await route.abort(); // ...but the shopper never hears about it
  });
  await page
    .getByRole('button', { name: /place order/i })
    .last()
    .click();
  await expect(page.getByRole('alert')).toContainText('couldn’t reach the shop');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page).toHaveURL(/\/order-confirmation\/$/);
  expect(await emailsTo(page.request, email)).toHaveLength(1);
});

test('empty cart, checkout and confirmation pages are friendly', async ({ page }) => {
  await open(page, '/cart/');
  await expect(page.getByRole('heading', { name: 'Girl, where are the nails?' })).toBeVisible();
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

test('a code works once: at checkout it is refused, and the order goes on without it', async ({
  page,
}) => {
  const email = newEmail();
  const toCheckoutWithCode = async () => {
    await addVelvetOxblood(page);
    await open(page, '/cart/');
    await page.getByRole('button', { name: 'Increase quantity for Velvet Oxblood' }).click();
    await page.getByLabel('Promo code').fill('velvet250');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('−₹250')).toBeVisible();
    await open(page, '/checkout/');
  };
  await toCheckoutWithCode();
  await fillAddress(page, email);
  await placeOrder(page);

  // The same person again, with another phone number and address. Not signed in, so the bag can't know.
  await toCheckoutWithCode();
  await fillAddress(page, email.toUpperCase());
  const place = page.getByRole('button', { name: /place order/i });
  await expect(place).toHaveText('Place order — ₹2,348');
  await place.click();
  const refusal = page.getByRole('alert');
  await expect(refusal).toContainText(
    'You have already used VELVET250. Each code works once per customer. Without the code, your total is ₹2,598.',
  );
  await expect(refusal).toBeInViewport({ ratio: 1 });
  await expect(place).toHaveText('Place order — ₹2,598');
  expect(await noSidewaysScroll(page)).toBe(true);
  expect(await smallTargets(page)).toEqual([]);
  await settled(page);
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);

  await page.getByRole('button', { name: 'Remove the code' }).click();
  await expect(refusal).toHaveCount(0);
  await expect(place).toBeFocused();
  await expect(place).toBeInViewport();
  await placeOrder(page);
  await expect(page.getByText('−₹250')).toHaveCount(0);
});

test('clearing the search box leaves no empty ?q= in the URL', async ({ page }) => {
  await open(page, '/search/?q=pearl');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page).toHaveURL(/\/search\/$/);
});

test('an old price in the bag is corrected and shown before anything is charged', async ({
  page,
}) => {
  await addVelvetOxblood(page);
  await page.evaluate(() => {
    const cart = JSON.parse(localStorage.getItem('veraah:cart:v1')!);
    cart.items[0].unitPrice = 1; // as if the price had changed since it was added
    localStorage.setItem('veraah:cart:v1', JSON.stringify(cart));
  });
  await open(page, '/checkout/');
  await expect(
    page.getByRole('alert').filter({ hasText: 'prices in your bag have changed' }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(
    'Velvet Oxblood · Almond · Medium · Size S: ₹1 → ₹1,299',
  );
  await expect(page.getByRole('button', { name: /place order — ₹1,399/i })).toBeVisible(); // real price
  await fillAddress(page);
  await placeOrder(page);
  await expect(page.getByText('₹1,399')).toBeVisible();
});

test('the confirmation page forgets an order after an hour', async ({ page }) => {
  await buyOneSet(page);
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

test('a PIN code at the checkout fills in the city and state, and never what is typed', async ({
  page,
}) => {
  await addVelvetOxblood(page);
  await open(page, '/checkout/');
  const pin = page.getByLabel('PIN code');
  const city = page.getByLabel('City');
  const state = page.getByLabel('State');
  await pin.fill('400050');
  await expect(page.getByText('Mumbai, Maharashtra. We deliver here.')).toBeVisible();
  await expect(city).toHaveValue('Mumbai');
  await expect(state).toHaveValue('Maharashtra');

  await pin.fill('190001'); // the tests' courier doesn't go there
  await expect(
    page.getByText('Srinagar, Jammu and Kashmir. We don’t deliver to this PIN code yet.'),
  ).toBeVisible();
  await expect(city).toHaveValue('Srinagar');

  await city.fill('Bandra');
  await pin.fill('400050');
  await expect(state).toHaveValue('Maharashtra');
  await expect(city).toHaveValue('Bandra');

  // Without an answer the form still works, and nothing is claimed.
  await page.route('**/delivery/*', (route) => route.abort());
  await pin.fill('411001');
  await expect(page.getByText('We deliver here.')).toBeHidden();
  await expect(page.getByText('Looking up your PIN code…')).toBeHidden();
  await expect(state).toHaveValue('Maharashtra');
});

test('the PIN result stays when a non-digit is typed, and a pasted +91 number keeps its digits', async ({
  page,
}) => {
  await addVelvetOxblood(page);
  await open(page, '/cart/');
  const pin = page.getByLabel('Estimate delivery by PIN code');
  await pin.fill('400050');
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText(/Delivery then takes/)).toBeVisible();
  await pin.press('x'); // not a digit: the PIN is unchanged
  await expect(page.getByText(/Delivery then takes/)).toBeVisible();
  await pin.press('Backspace'); // a different PIN: the old result goes
  await expect(page.getByText(/Delivery then takes/)).toHaveCount(0);
  await pin.fill('190001'); // the tests' courier doesn't go there
  await page.getByRole('button', { name: 'Check' }).click();
  await expect(page.getByText('We don’t deliver to this PIN code yet.')).toBeVisible();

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
    cart.items[0].variantId = 'set-lavender-mist:squoval:short:XS'; // sold out
    cart.items[0].unitPrice = 1199;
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

test.describe('FAQ and contact', () => {
  test('the FAQ opens on a category from the link, searches, and clears', async ({ page }) => {
    await open(page, '/faq/?category=returns');
    await expect(
      page.getByRole('button', { name: 'Cancelling and refunds', pressed: true }),
    ).toBeVisible();
    await expect(page.getByRole('status')).toContainText('6 questions');
    await expect(page.getByText('Can I return or exchange an order?')).toBeVisible();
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
    await expect(page.getByRole('status')).toContainText('23 questions');
    await expect(page).not.toHaveURL(/q=|category=/);
  });

  test('a FAQ answer opens and reads, and the search survives a reload', async ({ page }) => {
    await open(page, '/faq/?q=glue');
    await expect(page.getByLabel('Search the FAQ')).toHaveValue('glue');
    await page.getByText('Should I use sticky tabs or glue?').click();
    await expect(page.getByText('Nail glue holds for longer')).toBeVisible();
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
    const chart = page.getByRole('table', { name: /^Nail width/ });
    await expect(chart).toContainText('18 mm'); // size 0
    await expect(chart.getByRole('row')).toHaveCount(11); // header + sizes 0 to 9
    await expect(page.getByRole('row', { name: /^M / })).toHaveText(
      /17 mm.*13 mm.*14 mm.*12 mm.*10 mm/s,
    );
    expect(await noSidewaysScroll(page)).toBe(true);

    // Each shape and length has its own chart, and the address leads back to it.
    const pick = (name: string) => page.getByRole('button', { name, exact: true });
    await pick('Stiletto').click();
    await expect(page.getByText('Showing sizes for Stiletto, long.')).toBeVisible();
    await expect(pick('Short')).toHaveCount(0); // no stiletto that short
    await pick('Medium').click();
    await page.reload();
    await expect(page.getByText('Showing sizes for Stiletto, medium.')).toBeVisible();
    await expect(pick('Medium')).toHaveAttribute('aria-pressed', 'true');

    const addKit = page.getByRole('button', { name: /^add sizing kit/i });
    await addKit.scrollIntoViewIfNeeded(); // the button wakes up once it is on screen
    await page.waitForFunction(
      () => !document.querySelector('astro-island[client="visible"][ssr]'),
    );
    await addKit.click();
    await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('Sizing Kit');
    await expect(page.getByRole('dialog', { name: 'Your bag' })).toContainText('₹199');
  });

  test('the apply guide on a phone shows the card, not the twelve steps', async ({ page }) => {
    test.skip(test.info().project.name !== 'mobile', 'phones only');
    await open(page, '/guide/apply-and-remove/');
    const card = page.getByRole('img', { name: /instruction card/ });
    await card.scrollIntoViewIfNeeded();
    await expect(card).toBeVisible();
    await expect
      .poll(() => card.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    // As wide as the page's text, so its lettering is as large as the screen allows.
    expect((await card.boundingBox())!.width).toBeGreaterThan(320);
    // The steps take no room on the screen. Screen readers can't read a picture, so they keep them.
    for (const steps of await page.locator('main ol.grid').all()) {
      await expect(steps).toHaveCSS('width', '1px');
    }
    await expect(page.getByRole('heading', { level: 3 })).toHaveCount(12);
    await expect(page.getByText('Dry-fit every press-on')).toBeVisible();
    expect(await noSidewaysScroll(page)).toBe(true);
  });

  test('the apply guide lists twelve steps', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'phones show only the card');
    await open(page, '/guide/apply-and-remove/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Apply in minutes');
    await expect(
      page.getByRole('list').filter({ has: page.getByRole('heading', { level: 3 }) }),
    ).toHaveCount(2);
    await expect(page.getByRole('heading', { level: 3 })).toHaveText([
      'Buff',
      'Push back cuticles',
      'Wipe',
      'Add tabs or glue',
      'Place at 45°',
      'Press and hold',
      'Soak',
      'Lift',
      'Wipe your nails',
      'File the back',
      'Wipe the back',
      'Store',
    ]);
    // Every step has its own picture, and each one loads.
    const pictures = page.locator('main ol.grid > li img');
    await expect(pictures).toHaveCount(12);
    for (const picture of await pictures.all()) {
      await picture.scrollIntoViewIfNeeded();
      await expect(picture).toHaveJSProperty('naturalWidth', 800);
    }
    // Trying the size first isn't on the card, so it is a note above step 1.
    await expect(page.getByText('Dry-fit every press-on')).toContainText('Before you start:');
    await expect(page.getByRole('link', { name: 'how to find your size' })).toHaveAttribute(
      'href',
      '/sizing-guide/',
    );
    // The link in the opening sentence is separated from the words before it.
    await expect(page.getByText('Not sure of your size yet?')).toContainText(
      'Start with the sizing guide.',
    );
    expect(await noSidewaysScroll(page)).toBe(true);
  });

  test('a policy page has a contents list that jumps to its sections', async ({ page }) => {
    await open(page, '/policies/shipping-policy/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shipping policy');
    await expect(page.getByText('₹100').first()).toBeVisible(); // from the store config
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
