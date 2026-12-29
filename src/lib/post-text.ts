/**
 * The text of a Journal post. The admin types plain text with a few marks: "## " before a heading,
 * "- " or "1. " before a list line, **bold**, [words](address), and ![what it shows](photo) on a line
 * of its own. It becomes blocks here and elements in PostText.tsx, never HTML, so no code can hide in it.
 */
import { isPhotoAddress, photoAddress } from './drive-photo';

export type Inline = { text: string; bold?: boolean; href?: string };
export type Block =
  | { kind: 'heading'; content: Inline[] }
  | { kind: 'paragraph' | 'bullets' | 'numbers'; lines: Inline[][] }
  | { kind: 'photo'; src: string; alt: string };

const MARKS = /\*\*(.+?)\*\*|(?<!!)\[([^\]]+)\]\(\s*([^)\s]+)\s*\)/g;
const PHOTO = /^!\[([^\]]*)\]\(\s*([^)\s]*)\s*\)$/;

/** Where a link may go: another website, an email address, or a page of the shop. */
const isLink = (href: string) => /^(?:https?:\/\/[^/]|mailto:\S+@|\/(?![/\\]))/i.test(href);

function inline(line: string): Inline[] {
  const parts: Inline[] = [];
  let end = 0;
  for (const match of line.matchAll(MARKS)) {
    if (match.index > end) parts.push({ text: line.slice(end, match.index) });
    const [all, bold, words, href] = match;
    if (bold) parts.push({ text: bold, bold: true });
    else parts.push(isLink(href!) ? { text: words!, href } : { text: words! });
    end = match.index + all.length;
  }
  if (end < line.length) parts.push({ text: line.slice(end) });
  return parts;
}

export function parsePost(text: string): Block[] {
  const blocks: Block[] = [];
  let paragraph = false; // whether the next line of text still belongs to the last block
  const addLine = (kind: 'paragraph' | 'bullets' | 'numbers', line: string, join: boolean) => {
    const last = blocks.at(-1);
    if (join && last?.kind === kind) last.lines.push(inline(line));
    else blocks.push({ kind, lines: [inline(line)] });
  };
  for (const line of text.split(/\r?\n/).map((l) => l.trim())) {
    const heading = /^#{1,6}\s+(.+)$/.exec(line)?.[1];
    const bullet = /^[-*•]\s+(.+)$/.exec(line)?.[1];
    const number = /^\d{1,3}[.)]\s+(.+)$/.exec(line)?.[1];
    const photo = PHOTO.exec(line);
    if (heading) blocks.push({ kind: 'heading', content: inline(heading) });
    else if (bullet) addLine('bullets', bullet, true);
    else if (number) addLine('numbers', number, true);
    else if (photo) blocks.push({ kind: 'photo', alt: photo[1]!, src: photoAddress(photo[2]!) });
    else if (line) addLine('paragraph', line, paragraph);
    paragraph = Boolean(line) && !heading && !bullet && !number && !photo;
  }
  return blocks;
}

/** What to correct before the text can be saved, or null. */
export function postTextProblem(text: string): string | null {
  for (const [, , words, href] of text.matchAll(MARKS)) {
    if (href && !isLink(href)) {
      return `The link “${words}” should start with https://, or with / for a page of the shop`;
    }
  }
  for (const block of parsePost(text)) {
    if (block.kind !== 'photo') {
      const lines = block.kind === 'heading' ? [block.content] : block.lines;
      if (lines.some((line) => plain(line).includes('!['))) {
        return 'Put each photo in the text on a line of its own';
      }
      continue;
    }
    if (!isPhotoAddress(block.src)) return 'A photo in the text has a wrong address. Add it again';
  }
  return null;
}

/** Photos in the text that nobody described are described by the post's title. */
export const withPhotoAlts = (text: string, title: string) => {
  const alt = title.replace(/[[\]]/g, ''); // these would end it early
  return text.replace(/^(\s*!\[)\s*(?=\]\()/gm, (_, start: string) => start + alt);
};

const plain = (parts: Inline[]) => parts.map((part) => part.text).join('');

/** The post in plain words, one line for each line of text. Headings and photos are left out. */
export const postLines = (text: string): string[] =>
  parsePost(text)
    .flatMap((block) => (block.kind === 'heading' || block.kind === 'photo' ? [] : block.lines))
    .map(plain);

/** The start of the text without its headings, for the Journal page. */
export function postSummary(text: string): string {
  const words = postLines(text).join(' ');
  return words.length <= 160 ? words : `${words.slice(0, 159).replace(/\s+\S*$/, '')}…`;
}
