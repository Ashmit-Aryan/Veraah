/** Stands in for Instagram in tests: one account, a few posts, and the servers its pictures come from. */
import sharp from 'sharp';

export const PRETEND_KEY = 'pretend-instagram-access-key-1234567890';
const PICTURES = 'https://scontent.cdninstagram.com';

/** A key made on Meta's "Unified login" page: Instagram's own address refuses it. */
export const BUSINESS_KEY = 'pretend-business-access-key-1234567890';
const ACCOUNT = '17841400000000001';

export interface Post {
  code: string;
  media_type: 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM';
  media_url?: string;
  thumbnail_url?: string;
  children?: { data: Omit<Post, 'code' | 'children'>[] };
}

/** A picture of one colour, so a test can tell which one the shop took. */
export const pictureAt = (colour: string) => `${PICTURES}/${colour}.jpg`;

export const POSTS: Post[] = [
  { code: 'PHOTO1', media_type: 'IMAGE', media_url: pictureAt('ff0000') },
  {
    code: 'ALBUM1',
    media_type: 'CAROUSEL_ALBUM',
    media_url: pictureAt('000000'),
    children: {
      data: [
        { media_type: 'IMAGE', media_url: pictureAt('00ff00') },
        { media_type: 'IMAGE', media_url: pictureAt('000000') },
      ],
    },
  },
  {
    code: 'REEL1',
    media_type: 'VIDEO',
    media_url: `${PICTURES}/reel.mp4`,
    thumbnail_url: pictureAt('0000ff'),
  },
];

export function pretendInstagram(posts: Post[] = POSTS, pageSize = 2) {
  const state = {
    key: PRETEND_KEY,
    accounts: [{ id: ACCOUNT, username: 'veraahh' }],
    posts,
    calls: [] as string[],
  };
  const fetcher = async (input: string | URL | Request): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);
    state.calls.push(url.href);
    const colour = /^\/([0-9a-f]{6})\.jpg$/.exec(url.pathname)?.[1];
    const business = url.origin === 'https://graph.facebook.com';
    if (url.origin !== 'https://graph.instagram.com' && !business) {
      if (!colour) return new Response('', { status: 404 });
      const picture = sharp({
        create: { width: 1440, height: 1800, channels: 3, background: `#${colour}` },
      });
      return new Response(new Uint8Array(await picture.jpeg().toBuffer()));
    }
    if (url.searchParams.get('access_token') !== (business ? BUSINESS_KEY : state.key)) {
      return Response.json({ error: { code: 190, message: 'Invalid token' } }, { status: 401 });
    }
    if (url.pathname === '/refresh_access_token') {
      state.key = `${state.key}-new`;
      return Response.json({ access_token: state.key, expires_in: 5_184_000 });
    }
    if (business && url.pathname.endsWith('/me/assigned_instagram_accounts')) {
      return Response.json({ data: state.accounts });
    }
    if (url.pathname.endsWith(business ? `/${ACCOUNT}/media` : '/me/media')) {
      const from = Number(url.searchParams.get('after') ?? 0);
      const next = new URL(url);
      next.searchParams.set('after', String(from + pageSize));
      return Response.json({
        data: state.posts.slice(from, from + pageSize).map(({ code, ...post }) => ({
          ...post,
          permalink: `https://www.instagram.com/p/${code}/`,
        })),
        paging: from + pageSize < state.posts.length ? { next: next.href } : {},
      });
    }
    return Response.json({ username: 'veraahh' });
  };
  return Object.assign(state, { fetch: fetcher as typeof fetch });
}
