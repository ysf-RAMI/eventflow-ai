import { renderMarkdown } from './markdown';

describe('renderMarkdown — safe AI reply rendering', () => {
  it('renders headings at the right level', () => {
    const html = renderMarkdown('# Top\n## Mid\n### Sub');
    expect(html).toContain('<h3>Top</h3>');
    expect(html).toContain('<h4>Mid</h4>');
    expect(html).toContain('<h5>Sub</h5>');
  });

  it('renders paragraphs with soft line breaks', () => {
    expect(renderMarkdown('line one\nline two')).toBe('<p>line one<br>line two</p>');
  });

  it('renders bold, italic and inline code', () => {
    const html = renderMarkdown('**bold** and *em* and `code`');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>em</em>');
    expect(html).toContain('<code>code</code>');
  });

  it('does not reformat content inside code spans', () => {
    expect(renderMarkdown('`**not bold**`')).toContain('<code>**not bold**</code>');
  });

  it('renders fenced code blocks without inline formatting', () => {
    const html = renderMarkdown('```\n**raw** <b>html</b>\n```');
    expect(html).toContain('<pre><code>');
    expect(html).toContain('**raw**');
    expect(html).not.toContain('<b>');
  });

  it('renders unordered and ordered lists', () => {
    expect(renderMarkdown('- a\n- b')).toBe('<ul><li>a</li><li>b</li></ul>');
    expect(renderMarkdown('1. a\n2. b')).toBe('<ol><li>a</li><li>b</li></ol>');
  });

  it('renders tables with header scope and a scroll wrapper', () => {
    const html = renderMarkdown('| Seat | Price |\n|---|---|\n| A1 | 45.00 |');
    expect(html).toContain('<div class="table-wrap"><table>');
    expect(html).toContain('<th scope="col">Seat</th>');
    expect(html).toContain('<td>45.00</td>');
    expect(html).toContain('<tbody>');
  });

  it('renders safe http(s) links only', () => {
    expect(renderMarkdown('[docs](https://example.com/x)')).toContain(
      '<a href="https://example.com/x" rel="noopener noreferrer">docs</a>',
    );
  });

  it('renders policy citations', () => {
    expect(renderMarkdown('Held seats expire [1].')).toContain('<sup class="cite">[1]</sup>');
  });

  // ---- security boundary ----

  it('escapes raw HTML instead of rendering it', () => {
    const html = renderMarkdown('<script>alert(1)</script>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('escapes event-handler injections in any construct', () => {
    expect(renderMarkdown('**<img src=x onerror=alert(1)>**')).not.toContain('<img');
    // The quote must be escaped, so no attribute can be injected after the link tag.
    const html = renderMarkdown('[x](https://a)" onmouseover="alert(1)');
    expect(html).not.toContain('onmouseover="');
    expect(html).toContain('&quot; onmouseover=&quot;');
  });

  it('drops javascript: and data: link URLs', () => {
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('<a ');
    expect(renderMarkdown('[x](data:text/html,<script>)')).not.toContain('<a ');
    expect(renderMarkdown('[x](javascript:alert(1))')).toContain('[x]');
  });

  it('leaves malformed or protocol-relative links as plain text', () => {
    expect(renderMarkdown('[x](//evil.example)')).not.toContain('<a ');
    expect(renderMarkdown('[x](ftp://example.com)')).not.toContain('<a ');
  });

  it('renders site-relative links (event and policy pages)', () => {
    const html = renderMarkdown('[Jazz night](/events/e-1) and [Refunds](/policies/doc#refunds)');
    expect(html).toContain('href="/events/e-1"');
    expect(html).toContain('href="/policies/doc#refunds"');
  });

  it('never renders a protocol-relative or pseudo-scheme href, even with a path after it', () => {
    expect(renderMarkdown('[x](//evil.example/path)')).not.toContain('<a ');
    expect(renderMarkdown('[x](javascript:void(0))')).not.toContain('<a ');
  });

  it('escapes HTML-looking table cell content', () => {
    const html = renderMarkdown('| a | b |\n|---|---|\n| <b> | ok |');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;b&gt;');
  });

  it('renders CRLF documents (backend policy files use Windows line endings)', () => {
    // Regression: a trailing "\r" made the heading regex fail and the block
    // scanner stall on the same line forever (infinite loop / heap OOM).
    const html = renderMarkdown('# Title\r\n\r\n## Section\r\nBody text.\r\n');
    expect(html).toContain('<h3>Title</h3>');
    expect(html).toContain('<h4>Section</h4>');
    expect(html).toContain('<p>Body text.</p>');
  });

  it('treats a bare CR line ending like a normal line break', () => {
    const html = renderMarkdown('# Title\rBody text.\r');
    expect(html).toContain('<h3>Title</h3>');
    expect(html).toContain('<p>Body text.</p>');
  });

  it('emits a stray pipe line as a paragraph instead of stalling on it', () => {
    // Regression: a "|" line that starts no valid table blocked the scanner
    // forever. It must be consumed as text.
    const html = renderMarkdown('choice A | choice B\n\nAfter.');
    expect(html).toContain('choice A | choice B');
    expect(html).toContain('<p>After.</p>');
  });
});
