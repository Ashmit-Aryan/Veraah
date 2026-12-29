import { existsSync, readFileSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import SizeCharts from '../src/components/islands/SizeCharts';
import { storeConfig } from '../src/data/store-config';
import { formatINR } from '../src/lib/format';
import { APPLY_STEPS, REMOVE_STEPS } from '../src/lib/guide';
import { POLICY_SLUGS, policyPages } from '../src/lib/policies';
import { sizeChartSchema, type ShopSettings } from '../src/lib/schemas';
import { FIRST_SIZE_CHARTS, fingersOf, MEASURE_STEPS } from '../src/lib/sizing';
import { changedSettings, settings } from './setup';

const textOf = (slug: string, from = changedSettings) => {
  const policy = policyPages(from).find((p) => p.slug === slug)!;
  return policy.sections.flatMap((s) => [...s.paragraphs, ...(s.list ?? [])]).join('\n');
};

describe('size charts', () => {
  it('starts with the tips the shop uses, each chart whole and right', () => {
    expect(FIRST_SIZE_CHARTS.map((chart) => `${chart.shape} ${chart.length}`)).toEqual([
      'almond long',
      'almond medium',
      'almond short',
      'coffin long',
      'coffin medium',
      'coffin short',
      'stiletto long',
      'stiletto medium',
    ]);
    for (const chart of FIRST_SIZE_CHARTS) {
      expect(sizeChartSchema.safeParse(chart).success).toBe(true);
      expect(chart.widths.map((_, size) => fingersOf(chart, size))).not.toContain('');
    }
  });

  it('refuses a size that is not narrower than the one before', () => {
    const [chart] = FIRST_SIZE_CHARTS;
    const widths = chart!.widths.with(4, 15); // the same as size 3
    const { error } = sizeChartSchema.safeParse({ ...chart, widths });
    expect(error?.issues.map((issue) => issue.path)).toEqual([['widths', 4]]);
  });

  it('shows the chart the link asks for, or says there is none', () => {
    const shown = (shape: string | null, length: string | null) =>
      renderToStaticMarkup(createElement(SizeCharts, { charts: FIRST_SIZE_CHARTS, shape, length }));
    expect(shown(null, null)).toContain('>Almond, long</strong>');
    expect(shown(null, null)).not.toContain('We have no chart');
    expect(shown('stiletto', 'medium')).toContain('>Stiletto, medium</strong>');
    const missing = shown('stiletto', 'short');
    expect(missing).toContain('We have no chart for stiletto, short yet.');
    expect(missing).toContain('>Stiletto, long</strong>');
    expect(shown('oval', 'short')).toContain('>Almond, long</strong>');
  });
});

describe('illustrated steps', () => {
  it('has 3 measuring steps and 6 + 6 apply and remove steps, each with an image on disk', () => {
    expect(MEASURE_STEPS).toHaveLength(3);
    expect(APPLY_STEPS).toHaveLength(6);
    expect(REMOVE_STEPS).toHaveLength(6);
    for (const step of [...MEASURE_STEPS, ...APPLY_STEPS, ...REMOVE_STEPS]) {
      expect(existsSync(`public${step.image}`), step.image).toBe(true);
      expect(step.title.length).toBeGreaterThan(0);
    }
  });

  it('says the same as the printed card, step by step', () => {
    const says = (steps: typeof APPLY_STEPS, words: RegExp[]) =>
      words.forEach((word, i) => expect(`${steps[i]!.title} ${steps[i]!.text}`).toMatch(word));
    says(APPLY_STEPS, [
      /buff/i,
      /push back.*cuticle pusher/i,
      /alcohol pad.*let it dry/i,
      /sticky tab.*or.*nail glue/i,
      /base.*45°/i,
      /hold for 30 seconds/i,
    ]);
    says(REMOVE_STEPS, [
      /warm, soapy water with a little oil for 10 to 15 minutes/i,
      /lift.*cuticle pusher.*do not force/i,
      /your own nails.*alcohol pad/i,
      /file the back/i,
      /wipe the back.*alcohol pad/i,
      /box/i,
    ]);
  });

  it('shows 6 + 6 different pictures, all of one size and quick to load', async () => {
    const files = [...APPLY_STEPS, ...REMOVE_STEPS].map((step) => `public${step.image}`);
    const contents = files.map((file) => readFileSync(file).toString('base64'));
    expect(new Set(contents).size).toBe(12);
    for (const file of files) {
      const { format, width, height } = await sharp(file).metadata();
      // The width and height StepCard gives a large picture.
      expect({ format, width, height }, file).toEqual({ format: 'webp', width: 800, height: 640 });
      expect(statSync(file).size, file).toBeLessThan(60_000);
    }
  });
});

describe('policy pages', () => {
  it('has the four policies, each with unique section ids and text', () => {
    const policies = policyPages(settings);
    expect(policies.map((p) => p.slug)).toEqual(POLICY_SLUGS);
    expect(POLICY_SLUGS).toHaveLength(4);
    for (const policy of policies) {
      const ids = policy.sections.map((s) => s.id);
      expect(new Set(ids).size, policy.slug).toBe(ids.length);
      expect(policy.sections.length, policy.slug).toBeGreaterThanOrEqual(5);
    }
  });

  it('states the fees, times and windows that are set now', () => {
    const { shipping, returns } = changedSettings;
    const text = textOf('shipping-policy');
    for (const amount of [shipping.standardFee, shipping.freeShippingThreshold]) {
      expect(text).toContain(formatINR(amount));
    }
    expect(text).toContain(shipping.shipsFrom);
    expect(text).toContain(`${shipping.dispatchDays.min} to ${shipping.dispatchDays.max}`);
    expect(text).toContain(`${shipping.standardEtaDays.min} to ${shipping.standardEtaDays.max}`);

    const returnsText = textOf('returns-policy');
    expect(returnsText).toContain(`${returns.cancelWindowHours} hours`);
    expect(returnsText).toContain(returns.refundTimeline);
    expect(returnsText).toContain(`${returns.damagedReportWindowHours} hours`);
  });

  it('says who runs the shop and handles complaints, once the admin has typed it', () => {
    for (const slug of ['terms-of-service', 'privacy-policy']) {
      expect(textOf(slug), slug).not.toMatch(/run by|grievance/);
    }
    const seller = { name: 'Test Owner', address: '1 Test Lane, Pune', phone: '+91 98765 43210' };
    const terms = textOf('terms-of-service', { ...settings, seller });
    expect(terms).toContain('Veraah is run by Test Owner, 1 Test Lane, Pune.');
    expect(textOf('privacy-policy', { ...settings, seller })).toContain(
      'Test Owner handles complaints',
    );
    const noPhone = { ...settings, seller: { ...seller, address: '', phone: '' } };
    expect(textOf('terms-of-service', noPhone)).toContain(
      `run by Test Owner. You can reach us at ${settings.contact.supportEmail}.`,
    );
  });

  it('promises to delete old data when the backend does', () => {
    expect(storeConfig.policies.keep.messageYears).toBe(1);
    expect(textOf('privacy-policy')).toMatch(/deletes messages, .* by itself after 1 year\./);
  });

  it('says how payments by hand work, while they are', () => {
    const byHand: ShopSettings = {
      ...settings,
      payments: { methods: ['upi'], demo: false, byHand: true, giftCards: false },
    };
    expect(textOf('terms-of-service', byHand)).toMatch(/directly to our UPI ID.*confirmed once/);
    expect(textOf('privacy-policy', byHand)).toContain('UTR');
    expect(textOf('privacy-policy', byHand)).not.toContain('Payment providers');
    expect(textOf('privacy-policy')).toContain('Payment providers');
  });

  it('names only the ways to pay that are open', () => {
    expect(textOf('terms-of-service')).toContain('by UPI, card or wallet');
    const off: ShopSettings = {
      ...settings,
      payments: { methods: [], demo: false, byHand: false, giftCards: false },
    };
    expect(textOf('terms-of-service', off)).toContain('You pay online when you order.');
    for (const slug of ['shipping-policy', 'privacy-policy']) {
      expect(textOf(slug), slug).toMatch(/gift card/i);
      expect(textOf(slug, off), slug).not.toMatch(/gift card/i);
    }
  });
});
