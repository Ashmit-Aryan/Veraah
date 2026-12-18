/** Content collections. Journal posts are Markdown files in src/content/journal/ (draft copy). */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

export const JOURNAL_CATEGORIES = [
  'Style Notes',
  'Care & Reuse',
  'Rituals',
  'Behind the Atelier',
] as const;

const journal = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/journal' }),
  schema: z.object({
    title: z.string().min(1),
    description: z.string().min(50).max(170), // also the page's search snippet
    category: z.enum(JOURNAL_CATEGORIES),
    publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    cover: z.object({ src: z.string().min(1), alt: z.string().min(1) }),
    relatedProducts: z.array(z.string()).default([]),
  }),
});

export const collections = { journal };
