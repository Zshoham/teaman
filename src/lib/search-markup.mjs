/**
 * The Pagefind markup the site renders — what the search index reads, kept in
 * one place so a page cannot index its chrome by accident.
 *
 * Content pages mark their rendered Markdown with `data-pagefind-body`. Once
 * any page carries it, Pagefind indexes only marked regions and skips unmarked
 * pages entirely, so listings (the home feed, collection indexes, the deck
 * list) never surface as results, and a page's breadcrumbs, prompt headings,
 * tables of contents, byline and chapter navigation stay out of excerpts.
 *
 * Inside the body, interface chrome (a code block's language label and Copy
 * button, heading permalinks) carries `data-pagefind-ignore`.
 *
 * A result's title is never inferred: Pagefind's default is the page's first
 * `<h1>`, which on a listing is the `$ ls` prompt. Each content page names its
 * result explicitly through `SearchTitle.astro` (`data-pagefind-meta="title"`
 * on a hidden element, read as text — the attribute form `title:<value>`
 * cannot hold a comma).
 *
 * Client-safe and dependency-free.
 */

/** Attributes for the element wrapping a page's indexable content. */
export const SEARCH_BODY = Object.freeze({ 'data-pagefind-body': '' });

/** Attributes for chrome inside a search body that must not be indexed. */
export const SEARCH_IGNORE = Object.freeze({ 'data-pagefind-ignore': '' });

/** The HAST property form of `SEARCH_IGNORE`, for rehype plugins. */
export const SEARCH_IGNORE_PROPERTIES = Object.freeze({ dataPagefindIgnore: '' });

const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();

/**
 * A search result title: the page's own title, then what it belongs to,
 * joined with ` · `. Blank parts and a part repeating the one before it
 * (a guide whose first chapter shares its name) are dropped.
 *
 * @param {...(string | null | undefined)} parts  most specific first
 * @returns {string}
 */
export function searchTitle(...parts) {
  const kept = [];
  for (const part of parts.map(clean)) {
    if (!part) continue;
    if (kept.length && kept.at(-1).toLowerCase() === part.toLowerCase()) continue;
    kept.push(part);
  }
  return kept.join(' · ');
}
