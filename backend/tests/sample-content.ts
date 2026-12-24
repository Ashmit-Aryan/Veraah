/** Posts, looks and Instagram tiles for the browser tests. The real shop starts without any. */
const cover = (product: string) => ({
  src: `/images/products/${product}.svg`,
  alt: 'A press-on nail set',
});

/** Oldest first. The last one is a draft, which only the admin may see. */
export const samplePosts = [
  {
    title: 'Choosing a shape',
    text: 'Almond tapers to a soft point.\n\n## Oval\n\nOval follows the natural nail, so it suits typing and cooking.',
    cover: cover('swan-lake-pearl'),
    products: ['swan-lake-pearl', 'champagne-silk'],
    status: 'published',
  },
  {
    title: 'Before you start',
    text: [
      'Clean nails make all the difference.',
      '## Start with dry nails\n- Push back your **cuticles**\n- Wipe each nail',
      '![Velvet Oxblood on parchment](/images/products/velvet-oxblood.svg)',
      'Not sure of your size? See the [sizing guide](/sizing-guide/).',
    ].join('\n\n'),
    cover: cover('velvet-oxblood'),
    products: ['brush-on-glue', 'velvet-oxblood'],
    status: 'published',
  },
  { title: 'Not finished', text: 'Secret plans.', cover: null, products: [], status: 'draft' },
];

export const sampleLooks = [
  { title: 'Sangeet night', productSlug: 'velvet-oxblood' },
  { title: 'Morning pheras', productSlug: 'swan-lake-pearl' },
  { title: 'First day back', productSlug: 'rose-wax-french' },
].map((look) => ({ ...look, photo: cover(look.productSlug).src }));

export const sampleTiles = ['lavender-mist', 'champagne-silk'].map((product) => ({
  photo: cover(product).src,
  alt: 'Press-on nails on parchment',
  url: `https://www.instagram.com/p/${product}/`,
}));
