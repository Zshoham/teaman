/**
 * Add static chrome to Shiki code blocks after Astro has highlighted them.
 *
 * Astro's Shiki pass normalizes every fenced language into `data-language` on
 * the resulting `<pre class="astro-code">`. Running as a rehype plugin after
 * that pass lets this wrapper use the same language Astro actually rendered,
 * including its `plaintext` fallback for an unlabelled fence.
 *
 * Diagram fences deliberately bypass Shiki and therefore never receive the
 * `astro-code` class. Leaving them alone is important: Mermaid and PlantUML
 * replace their `<pre>` contents with SVG on the client.
 */

import { SEARCH_IGNORE_PROPERTIES } from './search-markup.mjs';

function hasClass(node, name) {
  // Hand-authored HAST normally uses `className`; Astro's Shiki replacement is
  // parsed from an HTML string and currently carries the literal `class` key.
  // Accept both so this stays compatible with either highlighter output shape.
  const className = node.properties?.className ?? node.properties?.class;
  if (Array.isArray(className)) return className.includes(name);
  return typeof className === 'string' && className.split(/\s+/).includes(name);
}

function languageOf(node) {
  const value = node.properties?.dataLanguage ?? node.properties?.['data-language'];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function text(value) {
  return { type: 'text', value };
}

function element(tagName, properties, children) {
  return { type: 'element', tagName, properties, children };
}

function textContent(node) {
  if (node.type === 'text') return node.value ?? '';
  return (node.children ?? []).map(textContent).join('');
}

// Box-drawing and block-element characters (U+2500–U+259F) are drawn to span
// the font's whole line box, so they join only at its natural line spacing.
// A block that draws with them is marked, and global.css sets it `normal`.
const BOX_DRAWING = /[\u2500-\u259F]/;

function wrapCodeBlock(pre, language) {
  return element('div', {
    className: ['code-block'],
    dataCodeBlock: '',
    dataLanguage: language,
    ...(BOX_DRAWING.test(textContent(pre)) ? { dataBoxDrawing: '' } : {}),
  }, [
    // The toolbar is interface, not code: kept out of search excerpts.
    element('div', { className: ['code-block-toolbar'], ...SEARCH_IGNORE_PROPERTIES }, [
      element('span', { className: ['code-block-language'] }, [text(language)]),
      element('button', {
        type: 'button',
        className: ['code-block-copy'],
        dataCopyCode: '',
        ariaLabel: `Copy ${language} code`,
      }, [text('Copy')]),
    ]),
    pre,
  ]);
}

function decorateChildren(parent) {
  if (!Array.isArray(parent.children)) return;

  parent.children = parent.children.map((child) => {
    if (child.type !== 'element') return child;

    const language = child.tagName === 'pre' && hasClass(child, 'astro-code')
      ? languageOf(child)
      : null;
    if (language && !hasClass(parent, 'code-block')) {
      return wrapCodeBlock(child, language);
    }

    decorateChildren(child);
    return child;
  });
}

export function rehypeCodeBlocks() {
  return tree => decorateChildren(tree);
}
