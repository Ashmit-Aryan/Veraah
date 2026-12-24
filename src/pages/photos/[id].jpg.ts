/** A photo uploaded in the admin, from the shop's own address: pages may load it, and so may WhatsApp. */
import type { APIRoute } from 'astro';
import { backendUrl } from '@/lib/backend-url.mjs';

export const GET: APIRoute = async ({ params }) => {
  const backend = backendUrl(import.meta.env.PUBLIC_API_URL);
  const photo = await fetch(`${backend}/photos/${encodeURIComponent(params.id ?? '')}`);
  if (!photo.ok) return new Response(null, { status: photo.status });
  return new Response(photo.body, {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'public, max-age=31536000, immutable', // its address changes with the picture
    },
  });
};
