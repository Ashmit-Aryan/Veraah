import { describe, expect, it } from 'vitest';
import { cn, formatDate, formatINR, pluralize, readingTime, toIsoDate } from '../src/lib/format';

describe('formatINR', () => {
  it('formats whole rupees with Indian digit grouping', () => {
    expect(formatINR(1299)).toBe('₹1,299');
    expect(formatINR(1399)).toBe('₹1,399');
    expect(formatINR(99999)).toBe('₹99,999');
    expect(formatINR(1234567)).toBe('₹12,34,567');
  });

  it('rounds fractional amounts and handles non-finite input', () => {
    expect(formatINR(1499.6)).toBe('₹1,500');
    expect(formatINR(Number.NaN)).toBe('₹0');
    expect(formatINR(Number.POSITIVE_INFINITY)).toBe('₹0');
  });
});

describe('formatDate', () => {
  it('formats dates in India time, so a night order shows the right day', () => {
    expect(formatDate('2026-12-15')).toBe('15 Dec 2026');
    expect(formatDate('2026-12-13T19:30:00Z')).toBe('14 Dec 2026'); // 01:00 on the 14th in India
    expect(formatDate('2026-01-01T23:59:59Z')).toBe('2 Jan 2026');
  });

  it('accepts Date objects and returns an empty string for invalid input', () => {
    expect(formatDate(new Date('2026-06-07T00:00:00Z'))).toBe('7 Jun 2026');
    expect(formatDate('not-a-date')).toBe('');
  });
});

describe('toIsoDate', () => {
  it('returns YYYY-MM-DD', () => {
    expect(toIsoDate('2026-12-16T10:20:30Z')).toBe('2026-12-16');
    expect(toIsoDate(new Date('2027-03-04T00:00:00Z'))).toBe('2027-03-04');
    expect(toIsoDate('invalid')).toBe('');
  });
});

describe('readingTime', () => {
  it('returns at least one minute and scales with word count', () => {
    expect(readingTime('')).toBe(1);
    expect(readingTime('Short note.')).toBe(1);
    const words = Array.from({ length: 401 }, () => 'word').join(' ');
    expect(readingTime(words)).toBe(3);
  });

  it('strips Markdown and HTML syntax before counting', () => {
    const markdown = '# Heading\n\n**Bold** text with a [link](https://example.com) and `code`.';
    expect(readingTime(markdown)).toBe(1);
    expect(readingTime(markdown)).toBeLessThanOrEqual(2);
  });
});

describe('cn', () => {
  it('joins truthy class names and skips falsy values', () => {
    expect(cn('btn', false, undefined, null, 'btn-primary', '')).toBe('btn btn-primary');
    expect(cn()).toBe('');
  });
});

describe('pluralize', () => {
  it('uses the singular form for one and the plural otherwise', () => {
    expect(pluralize(1, 'set')).toBe('1 set');
    expect(pluralize(6, 'set')).toBe('6 sets');
    expect(pluralize(0, 'tool')).toBe('0 tools');
    expect(pluralize(2, 'entry', 'entries')).toBe('2 entries');
  });
});
