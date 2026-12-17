/** Policy route stubs — replaced by content-collection entries in milestone (f). */
export const POLICY_STUBS = [
  {
    slug: 'shipping-policy',
    title: 'Shipping policy',
    lead: 'How Veraah sets are packed, dispatched and delivered across India. The approved policy copy arrives in milestone (f).',
  },
  {
    slug: 'returns-policy',
    title: 'Returns policy',
    lead: 'How returns and exchanges work for unopened sets. The approved policy copy arrives in milestone (f).',
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy policy',
    lead: 'What Veraah collects and how it is used. The approved policy copy arrives in milestone (f).',
  },
  {
    slug: 'terms-of-service',
    title: 'Terms of service',
    lead: 'The terms that govern your use of the Veraah storefront. The approved policy copy arrives in milestone (f).',
  },
] as const;

export type PolicyStub = (typeof POLICY_STUBS)[number];
