/** The text of a Journal post, on its page and in the admin's preview. */
import { Fragment } from 'react';
import { parsePost, type Inline } from '@/lib/post-text';

const Words = ({ parts }: { parts: Inline[] }) =>
  parts.map(({ text, bold, href }, i) =>
    href ? (
      <a key={i} href={href}>
        {text}
      </a>
    ) : bold ? (
      <strong key={i}>{text}</strong>
    ) : (
      <Fragment key={i}>{text}</Fragment>
    ),
  );

export default function PostText({ text }: { text: string }) {
  return parsePost(text).map((block, i) => {
    if (block.kind === 'heading') {
      return (
        <h2 key={i}>
          <Words parts={block.content} />
        </h2>
      );
    }
    if (block.kind === 'photo') {
      return (
        <img
          key={i}
          src={block.src}
          alt={block.alt}
          width={1200}
          height={900}
          loading="lazy"
          className="h-auto w-full rounded-xs border border-blush-mauve"
        />
      );
    }
    if (block.kind === 'paragraph') {
      return (
        <p key={i}>
          {block.lines.map((line, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              <Words parts={line} />
            </Fragment>
          ))}
        </p>
      );
    }
    const List = block.kind === 'bullets' ? 'ul' : 'ol';
    return (
      <List key={i}>
        {block.lines.map((line, j) => (
          <li key={j}>
            <Words parts={line} />
          </li>
        ))}
      </List>
    );
  });
}
