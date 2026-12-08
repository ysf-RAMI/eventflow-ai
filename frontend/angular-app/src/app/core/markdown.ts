/**
 * Safe Markdown renderer for AI assistant replies.
 *
 * Security model:
 * 1. The ENTIRE input is HTML-escaped first — raw HTML can never reach the DOM.
 * 2. Only the constructs below are re-introduced, from escaped text, with
 *    allowlisted tags and URL schemes (http/https only).
 * 3. The result is still passed through Angular's built-in HTML sanitizer
 *    ([innerHTML] without bypassing DomSanitizer) as a second boundary.
 *
 * Supported: headings (#..###), paragraphs, **bold**, *italic*, `inline code`,
 * ``` fenced code```, ordered + unordered lists, pipe tables, safe links and
 * [n] policy citations. Nothing else is interpreted.
 */

const CODE_STASH = '\u0000CODE%d\u0000';

/** Inline formatting applied to already-HTML-escaped text. */
function inline(escaped: string): string {
  // Stash code spans so no other rule reformats their content.
  const stashed: string[] = [];
  let s = escaped.replace(/`([^`]+)`/g, (_m, code: string) => {
    stashed.push(`<code>${code}</code>`);
    return CODE_STASH.replace('%d', String(stashed.length - 1));
  });

  // Safe links first: http(s) targets and site-relative paths (starting with a
  // single slash — no protocol-relative "//") survive; everything else is left
  // as plain text. Input is pre-escaped, so quote-based breakouts are inert.
  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/(?!\/)[^\s)]+)\)/g,
    '<a href="$2" rel="noopener noreferrer">$1</a>',
  );

  s = s
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(>])\*([^*\n]+)\*(?=[\s).,!?:;<]|$)/g, '$1<em>$2</em>')
    .replace(/\[(\d{1,2})\]/g, '<sup class="cite">[$1]</sup>');

  return s.replace(/\u0000CODE(\d+)\u0000/g, (_m, i: string) => stashed[Number(i)]);
}

function cells(row: string): string[] {
  return row
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

const isTableDivider = (row: string): boolean =>
  /^\s*\|?[\s:|-]+\|?\s*$/.test(row) && row.includes('-');

/**
 * Renders an AI reply to sanitized-by-construction HTML.
 * Block-level output: h3–h5, p, ul/ol>li, pre>code, table>thead/tbody>tr>th/td,
 * and div.table-wrap around tables for horizontal scroll on narrow screens.
 */
export function renderMarkdown(text: string): string {
  // Normalize CRLF/CR first: "\r" is a JS line terminator, so without this a
  // trailing "\r" makes the heading regex fail and the paragraph scanner
  // below could stall on the same line forever.
  const normalized = text.replace(/\r\n?/g, '\n');
  const escaped = normalized
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const lines = escaped.split('\n');
  const out: string[] = [];
  let i = 0;

  const flushList = (tag: 'ul' | 'ol'): void => {
    const items: string[] = [];
    const re = tag === 'ul' ? /^\s*[-*]\s+(.*)$/ : /^\s*\d+[.)]\s+(.*)$/;
    while (i < lines.length && re.test(lines[i])) {
      items.push(`<li>${inline(lines[i].replace(re, '$1'))}</li>`);
      i++;
    }
    out.push(`<${tag}>${items.join('')}</${tag}>`);
  };

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block.
    if (/^\s*```/.test(line)) {
      i++;
      const buf: string[] = [];
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      i++; // closing fence (or end of input)
      out.push(`<pre><code>${buf.join('\n')}</code></pre>`);
      continue;
    }

    // Heading.
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      const tag = `h${h[1].length + 2}`; // # → h3, ## → h4, ### → h5
      out.push(`<${tag}>${inline(h[2])}</${tag}>`);
      i++;
      continue;
    }

    // Table: header row, divider row, then body rows.
    if (line.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1]) && !isTableDivider(line)) {
      const header = cells(line);
      i += 2;
      const body: string[] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        body.push(lines[i]);
        i++;
      }
      const head = header.map((c) => `<th scope="col">${inline(c)}</th>`).join('');
      const rows = body
        .map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
        .join('');
      out.push(
        `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`,
      );
      continue;
    }

    // Lists.
    if (/^\s*[-*]\s+/.test(line)) {
      flushList('ul');
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      flushList('ol');
      continue;
    }

    // Paragraph: consecutive plain lines, soft-wrapped with <br>.
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*(#{1,3}\s|[-*]\s|\d+[.)]\s|```|\|)/.test(lines[i])
    ) {
      para.push(lines[i]);
      i++;
    }
    if (para.length === 0) {
      // The line carries a block marker the branches above did not consume
      // (e.g. a "|" line that is not a table). Emit it as its own paragraph so
      // the outer loop always advances — never re-scan the same line.
      para.push(lines[i]);
      i++;
    }
    out.push(`<p>${para.map((l) => inline(l)).join('<br>')}</p>`);
  }

  return out.join('');
}
