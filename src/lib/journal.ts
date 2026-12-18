/** Journal posts, newest first, and "read next" picks. */
import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'journal'>;

export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('journal');
  return posts.sort((a, b) => b.data.publishedAt.localeCompare(a.data.publishedAt));
}

/** Other posts, same category first, then newest. */
export function relatedPosts(posts: Post[], current: Post, limit = 2): Post[] {
  const others = posts.filter((post) => post.id !== current.id);
  const same = (post: Post) => (post.data.category === current.data.category ? 0 : 1);
  return others.sort((a, b) => same(a) - same(b)).slice(0, limit);
}
