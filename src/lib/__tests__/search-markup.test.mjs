import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import * as pagefind from 'pagefind';
import { createSiteMarkdownRenderer } from '../site-markdown.mjs';
import { SEARCH_BODY, SEARCH_IGNORE, searchTitle } from '../search-markup.mjs';

describe('searchTitle', () => {
  it('joins the page with what it belongs to', () => {
    expect(searchTitle('Adding Notes', 'Using This System')).toBe('Adding Notes · Using This System');
  });

  it('drops blank parts and a part repeating the one before it', () => {
    expect(searchTitle('  Using   This System ', 'using this system')).toBe('Using This System');
    expect(searchTitle(undefined, '', 'Notes')).toBe('Notes');
    expect(searchTitle()).toBe('');
  });

  it('keeps commas, which the attribute form of Pagefind metadata cannot', () => {
    expect(searchTitle('Ownership, borrowing')).toBe('Ownership, borrowing');
  });
});

const attrs = map => Object.entries(map).map(([key, value]) => `${key}="${value}"`).join(' ');

// The markup as the content pages render it, around the site's real Markdown
// pipeline, indexed by the real Pagefind — so what a result shows is what the
// index actually holds, not what the markup was meant to do.
describe('the indexed page', () => {
  let scratch;
  let records;

  beforeAll(async () => {
    scratch = mkdtempSync(join(tmpdir(), 'teaman-search-markup-'));
    mkdirSync(join(scratch, 'vault'));
    const renderer = await createSiteMarkdownRenderer({
      vaultDir: join(scratch, 'vault'),
      base: '/',
      engineDir: fileURLToPath(new URL('../../..', import.meta.url)),
      diagramCacheDir: join(scratch, 'diagrams'),
    });
    const { code: prose } = await renderer.render(
      'Install it first.\n\n```\nbun add teaman\n```\n\n## Frontmatter, briefly\n\nTitles and tags.\n',
      { fileURL: pathToFileURL(join(scratch, 'vault', 'guides', 'g', 'adding-notes.md')) },
    );
    const page = body => `<!doctype html><html lang="en"><head><title>Doc</title></head><body>${body}</body></html>`;

    const { index } = await pagefind.createIndex({ forceLanguage: 'en' });
    await index.addHTMLFile({
      url: '/guides/g/adding-notes/',
      content: page(`
        <nav ${attrs(SEARCH_IGNORE)}>$ cat ~/vault/guides</nav>
        <aside><ol><li>01 Introduction</li><li>02 Adding Notes</li></ol></aside>
        <h1>Adding Notes</h1>
        <span hidden data-pagefind-ignore data-pagefind-meta="title">${searchTitle('Adding Notes', 'Using, This System')}</span>
        <div>114 words · 1 min read</div>
        <div class="prose" ${attrs(SEARCH_BODY)}>${prose}</div>
        <nav>Next: Creating Slides</nav>`),
    });
    // A listing: its prompt heading is the first h1 and nothing is marked.
    await index.addHTMLFile({
      url: '/guides/',
      content: page(`<h1 ${attrs(SEARCH_IGNORE)}><span>Guides</span>$ ls -t ~/vault/guides</h1><ul><li>Using This System</li></ul>`),
    });
    const out = join(scratch, 'pagefind');
    await index.writeFiles({ outputPath: out });
    records = readdirSync(join(out, 'fragment')).map(file =>
      JSON.parse(gunzipSync(readFileSync(join(out, 'fragment', file))).toString().replace(/^pagefind_dcd/, '')));
  }, 60_000);

  afterAll(async () => {
    await pagefind.close();
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  it('indexes content pages only, never a listing', () => {
    expect(records.map(record => record.url)).toEqual(['/guides/g/adding-notes/']);
  });

  it('titles the result explicitly', () => {
    expect(records[0].meta.title).toBe('Adding Notes · Using, This System');
  });

  it('holds the prose and the code, not the page chrome or the code toolbar', () => {
    const { content } = records[0];
    expect(content).toContain('Install it first.');
    expect(content).toContain('bun add teaman');
    for (const junk of ['plaintext', 'Copy', '$ cat', 'Introduction', 'min read', 'Next:']) {
      expect(content).not.toContain(junk);
    }
  });

  it('keeps headings as sub-results', () => {
    expect(records[0].anchors.map(anchor => anchor.text)).toContain('Frontmatter, briefly');
  });
});

// Every content route marks its body and names its result; a route that
// forgets either would index its chrome, or vanish from search entirely.
describe('content routes', () => {
  const read = path => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8');

  it.each([
    'pages/notes/[...slug].astro',
    'pages/references/[...slug].astro',
    'pages/guides/[...slug].astro',
    'components/daily/DaySection.astro',
  ])('%s marks its prose as the search body', path => {
    expect(read(path)).toMatch(/class="prose[^"]*" \{\.\.\.SEARCH_BODY\}/);
  });

  it.each([
    'pages/notes/[...slug].astro',
    'pages/references/[...slug].astro',
    'pages/guides/[...slug].astro',
    'pages/daily/[week].astro',
  ])('%s names its result', path => {
    expect(read(path)).toContain('<SearchTitle parts=');
  });
});
