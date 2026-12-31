/**
 * The shop's own Instagram account, so that a post's link is enough for Home: the shop finds the post
 * there and keeps a copy of its first photo. Only the connected account's own posts are visible. The
 * owner pastes an access key made in Meta's dashboard, of either of two kinds:
 * - "Instagram login": asked of graph.instagram.com. It lasts 60 days, and the shop renews it weekly
 *   (main.ts).
 * - "Unified login" (a business key): asked of graph.facebook.com, with the account's ID. It lasts as
 *   long as Meta's configuration says, and renewing it needs the app's secret, which the shop doesn't have.
 */
import sharp from 'sharp';
import { z } from 'zod';
import type { InstagramAccount } from '@/lib/schemas';
import { one, run, type Db } from './db.ts';
import { fieldError } from './http.ts';
import { keepPhoto } from './photos.ts';
import { getSettings } from './settings.ts';

const API = 'https://graph.instagram.com';
const BUSINESS_API = 'https://graph.facebook.com';
const VERSION = 'v26.0';
/** Instagram's picture servers. The shop fetches nothing from anywhere else. */
const PICTURE_HOSTS = /(^|\.)(cdninstagram\.com|fbcdn\.net)$/;
const DAY_MS = 24 * 3_600_000;
/** How far back a link is looked for: 10 pages of 100 posts. */
const MOST_PAGES = 10;

type Fetch = typeof fetch;

interface Linked {
  token: string;
  username: string;
  refreshed_at: string;
  /** The account's ID, with a business key. Null with an Instagram login key. */
  account_id: string | null;
}
const linked = (db: Db) =>
  one<Linked>(db, 'SELECT token, username, refreshed_at, account_id FROM instagram WHERE id = 1');

/** The key itself never leaves the server again. */
export function instagramAccount(db: Db, now = new Date()): InstagramAccount {
  const row = linked(db);
  if (!row) return { connected: false };
  // How long a business key lasts isn't known here: saving a tile says when Meta refuses it.
  const expired = !row.account_id && now.getTime() - Date.parse(row.refreshed_at) > 60 * DAY_MS;
  return { connected: true, username: row.username, expired };
}

/** Instagram said no: `signedOut` when the key itself is no longer good. */
class Refused extends Error {
  readonly signedOut: boolean;
  constructor(signedOut: boolean) {
    super('Instagram refused the request');
    this.signedOut = signedOut;
  }
}

async function ask<T>(get: Fetch, url: string | URL, shape: z.ZodType<T>): Promise<T> {
  const response = await get(url, { signal: AbortSignal.timeout(10_000) });
  const body: unknown = await response.json();
  if (!response.ok) {
    const code = z.object({ error: z.object({ code: z.number() }) }).safeParse(body);
    throw new Refused(code.success && code.data.error.code === 190);
  }
  return shape.parse(body);
}

const address = (path: string, params: Record<string, string>, api = API) =>
  `${api}${path}?${new URLSearchParams(params).toString()}`;

const keySchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^[\w-]{20,1000}$/, 'Paste the whole access key, with nothing around it'),
});

/** Whose key this is: asked as an Instagram login key first, then as a business key. */
async function ownerOf(db: Db, get: Fetch, token: string) {
  try {
    const me = address(`/${VERSION}/me`, { fields: 'username', access_token: token });
    const { username } = await ask(get, me, z.object({ username: z.string() }));
    return { username, accountId: null };
  } catch {
    // Not that kind.
  }
  const assigned = address(
    `/${VERSION}/me/assigned_instagram_accounts`,
    { fields: 'id,username', access_token: token },
    BUSINESS_API,
  );
  const account = z.object({ id: z.string().regex(/^\d+$/), username: z.string() });
  let accounts: z.infer<typeof account>[];
  try {
    ({ data: accounts } = await ask(get, assigned, z.object({ data: z.array(account) })));
  } catch {
    throw fieldError('token', 'Instagram didn’t accept this key. Make a new one and paste it here');
  }
  // Of several, the one the settings name.
  const handle = getSettings(db).contact.instagramHandle.replace('@', '').toLowerCase();
  const chosen = accounts.find((a) => a.username.toLowerCase() === handle) ?? accounts[0];
  if (!chosen) {
    throw fieldError(
      'token',
      'This key has no Instagram account. Add the account in Meta, then make a new key',
    );
  }
  return { username: chosen.username, accountId: chosen.id };
}

export async function connectInstagram(db: Db, input: unknown, get: Fetch = fetch) {
  const { token } = keySchema.parse(input);
  const { username, accountId } = await ownerOf(db, get, token);
  run(
    db,
    `INSERT OR REPLACE INTO instagram (id, token, username, refreshed_at, account_id)
     VALUES (1, ?, ?, ?, ?)`,
    token,
    username,
    new Date().toISOString(),
    accountId,
  );
  return instagramAccount(db);
}

export function disconnectInstagram(db: Db) {
  run(db, 'DELETE FROM instagram');
  return instagramAccount(db);
}

/** A key can be renewed once it is a day old. Weekly leaves many tries before the 60 days end. */
export async function refreshInstagram(db: Db, get: Fetch = fetch, now = new Date()) {
  const row = linked(db);
  if (!row || row.account_id) return;
  if (now.getTime() - Date.parse(row.refreshed_at) < 7 * DAY_MS) return;
  const renew = address('/refresh_access_token', {
    grant_type: 'ig_refresh_token',
    access_token: row.token,
  });
  const { access_token } = await ask(get, renew, z.object({ access_token: z.string() }));
  // Only the key that was renewed: the owner may have connected another one meanwhile.
  run(
    db,
    'UPDATE instagram SET token = ?, refreshed_at = ? WHERE token = ?',
    access_token,
    now.toISOString(),
    row.token,
  );
}

export function startRefreshingInstagram(db: Db): () => void {
  const renew = () =>
    void refreshInstagram(db).catch((error: unknown) =>
      console.warn('The Instagram key was not renewed; trying again tomorrow.', String(error)),
    );
  renew();
  const timer = setInterval(renew, DAY_MS);
  timer.unref();
  return () => clearInterval(timer);
}

const pictureSchema = z.object({
  media_type: z.string(),
  media_url: z.string().optional(),
  thumbnail_url: z.string().optional(),
});
const postSchema = pictureSchema.extend({
  permalink: z.string().optional(),
  children: z.object({ data: z.array(pictureSchema) }).optional(),
});
type Post = z.infer<typeof postSchema>;
const pageSchema = z.object({
  data: z.array(postSchema),
  paging: z.object({ next: z.string().optional() }).optional(),
});

/** The part of a post's link that names it. */
const codeOf = (url: string) =>
  /instagram\.com\/(?:[\w.]+\/)?(?:p|reel|tv)\/([\w-]+)/.exec(url)?.[1];

/** The account's posts with these codes. */
async function findPosts(get: Fetch, { token, account_id }: Linked, codes: Set<string>) {
  const found = new Map<string, Post>();
  const api = account_id ? BUSINESS_API : API;
  let next: string | undefined = address(
    `/${VERSION}/${account_id ?? 'me'}/media`,
    {
      fields:
        'permalink,media_type,media_url,thumbnail_url,children{media_type,media_url,thumbnail_url}',
      limit: '100',
      access_token: token,
    },
    api,
  );
  for (let page = 0; next?.startsWith(`${api}/`) && page < MOST_PAGES; page += 1) {
    const { data, paging }: z.infer<typeof pageSchema> = await ask(get, next, pageSchema);
    for (const post of data) {
      const code = codeOf(post.permalink ?? '');
      if (code && codes.has(code)) found.set(code, post);
    }
    next = found.size < codes.size ? paging?.next : undefined;
  }
  return found;
}

/** A copy of the post's first photo (a video's cover), kept with the shop's other photos. */
async function copyPicture(db: Db, get: Fetch, post: Post): Promise<string> {
  const first = post.children?.data[0] ?? post;
  const source = new URL((first.media_type === 'VIDEO' ? first.thumbnail_url : first.media_url)!);
  if (source.protocol !== 'https:' || !PICTURE_HOSTS.test(source.hostname)) {
    throw new Error('Not an Instagram picture');
  }
  const response = await get(source, { redirect: 'error', signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error('The picture did not come');
  const webp = await sharp(Buffer.from(await response.arrayBuffer()), {
    limitInputPixels: 40_000_000,
  })
    .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80, smartSubsample: true })
    .toBuffer();
  return keepPhoto(db, webp);
}

const tileSchema = z.looseObject({ photo: z.string(), url: z.string() });
type Tile = z.infer<typeof tileSchema>;

/**
 * The list the owner is saving, with the photos fetched: for a tile with a link and no photo, and for
 * one whose link now names another post than its photo came from. Anything else comes back as it is,
 * for saveInstagramTiles (content.ts) to check.
 */
export async function withInstagramPhotos(
  db: Db,
  input: unknown,
  saved: Tile[],
  get: Fetch = fetch,
): Promise<unknown> {
  const parsed = z.array(tileSchema).max(6).safeParse(input);
  if (!parsed.success) return input;
  const tiles = parsed.data;
  const row = linked(db);
  const wanted = tiles.flatMap((tile, i) => {
    const code = codeOf(tile.url);
    const before = saved.filter((old) => old.photo === tile.photo);
    const moved = before.length > 0 && !before.some((old) => codeOf(old.url) === code);
    return code && (!tile.photo || (row && moved)) ? [{ tile, i, code }] : [];
  });
  if (wanted.length === 0) return tiles;
  if (!row) {
    throw fieldError(
      `${wanted[0]!.i}.photo`,
      'Add a photo, or connect Instagram below and the link is enough',
    );
  }

  let posts = new Map<string, Post>();
  let failure = '';
  try {
    posts = await findPosts(get, row, new Set(wanted.map(({ code }) => code)));
  } catch (error) {
    failure =
      error instanceof Refused && error.signedOut
        ? 'Instagram has signed the shop out. Connect it again below, or upload the photo'
        : 'Instagram didn’t answer. Try again, or upload the photo';
  }
  for (const { tile, i, code } of wanted) {
    const post = posts.get(code);
    try {
      if (!post) throw new Error('No such post');
      tile.photo = await copyPicture(db, get, post);
    } catch {
      // A tile that already has a photo keeps it.
      if (tile.photo) continue;
      throw fieldError(
        `${i}.url`,
        failure ||
          (post
            ? 'Instagram didn’t give this post’s photo. Upload it instead'
            : `That post isn’t on @${row.username}’s Instagram. Upload its photo instead`),
      );
    }
  }
  return tiles;
}
