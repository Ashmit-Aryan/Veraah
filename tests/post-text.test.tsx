import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import PostText from '@/components/ui/PostText';
import { postSummary, postTextProblem, withPhotoAlts } from '@/lib/post-text';

const html = (text: string) => renderToStaticMarkup(<PostText text={text} />);

describe('the text of a Journal post', () => {
  it('turns the marks into headings, lists, bold words, links and photos', () => {
    expect(html('One\nTwo\n\nThree **bold** and [here](/shop/)')).toBe(
      '<p>One<br/>Two</p><p>Three <strong>bold</strong> and <a href="/shop/">here</a></p>',
    );
    expect(html('## Title\n- a\n\n- b\n1. c\n2) d\nend')).toBe(
      '<h2>Title</h2><ul><li>a</li><li>b</li></ul><ol><li>c</li><li>d</li></ol><p>end</p>',
    );
    expect(html('![A hand](/photos/a.jpg)')).toMatch(/^<img src="\/photos\/a.jpg" alt="A hand"/);
    expect(
      html('![A hand](https://drive.google.com/file/d/19Fx6pTBdS-ZkoucTCId2QZ0z/view)'),
    ).toMatch(/src="https:\/\/lh3\.googleusercontent\.com\/d\/19Fx6pTBdS-ZkoucTCId2QZ0z=w1000"/);
    expect(html('5 * 3 ** 2, #tag and [no link]')).toBe('<p>5 * 3 ** 2, #tag and [no link]</p>');
    expect(html(' \n\n ')).toBe('');
  });

  it('never lets code through', () => {
    expect(html('<script>alert(1)</script>')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
    for (const href of ['javascript:alert', 'JAVASCRIPT:x', 'data:text/html,x', '//evil.example']) {
      expect(html(`[tap](${href})`)).toBe('<p>tap</p>');
      expect(postTextProblem(`[tap](${href})`)).toContain('“tap”');
    }
  });

  it('says what to correct', () => {
    expect(postTextProblem('Fine. [a](https://x.in) [b](mailto:a@b.in) [c](/faq/)')).toBeNull();
    expect(postTextProblem('![A hand](/photos/a.jpg)')).toBeNull();
    expect(postTextProblem('[a](https://)')).toContain('https://');
    expect(postTextProblem('![](/photos/a.jpg)')).toBeNull();
    expect(postTextProblem('![A hand](https://evil.example/a.jpg)')).toContain('wrong address');
    expect(postTextProblem('Look: ![A hand](/photos/a.jpg)')).toContain('line of its own');
  });

  it('describes a photo nobody described with the title of the post', () => {
    const text = 'Hi ![](x)\n![ ](/photos/a.jpg)\n![A hand](/photos/b.jpg)';
    expect(withPhotoAlts(text, 'My [first] post')).toBe(
      'Hi ![](x)\n![My first post](/photos/a.jpg)\n![A hand](/photos/b.jpg)',
    );
  });

  it('sums up with the start of the text, cut between words', () => {
    expect(postSummary('## Title\n\nHello **you**\nthere.\n\n## Next\n- More')).toBe(
      'Hello you there. More',
    );
    const long = postSummary('word '.repeat(60));
    expect(long.length).toBeLessThanOrEqual(160);
    expect(long).toMatch(/word…$/);
    expect(postSummary('')).toBe('');
  });
});
