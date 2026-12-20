import { describe, it, expect } from 'vitest';
import { assertCoversTypes, COLLECTIONS, CONTENT_DIRS, collectionFor, pagefindGlob } from '../collections.mjs';

describe('COLLECTIONS', () => {
  it('covers every content type the engine ships', () => {
    expect(COLLECTIONS.map(c => c.type)).toEqual([
      'note', 'reference', 'daily', 'guide', 'slides', 'decision',
    ]);
  });

  it('gives every type a unique dir, route and type', () => {
    for (const key of ['type', 'dir', 'route']) {
      const values = COLLECTIONS.map(c => c[key]);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it('only omits an empty message for types with no index page', () => {
    for (const collection of COLLECTIONS) {
      expect(collection.index).toBe(collection.emptyMessage !== null);
    }
  });

  // dailies/ is the one type whose vault directory and URL segment differ.
  it('serves dailies/ at /daily/', () => {
    expect(collectionFor('daily')).toMatchObject({ dir: 'dailies', route: 'daily' });
  });

  it('counts slides as decks while still naming the type "slides"', () => {
    expect(collectionFor('slides')).toMatchObject({
      label: 'slides',
      plural: 'slides',
      unit: 'deck',
      units: 'decks',
    });
  });

  it('throws on an unknown type rather than returning undefined', () => {
    expect(() => collectionFor('nope')).toThrow(/unknown collection type: nope/);
  });
});

describe('CONTENT_DIRS', () => {
  it('lists the vault directories the CLI scaffolds and checks', () => {
    expect(CONTENT_DIRS).toEqual([
      'notes', 'references', 'dailies', 'guides', 'slides', 'decisions',
    ]);
  });
});

describe('pagefindGlob', () => {
  it('includes nested documents and excludes listings and custom-record types', () => {
    const glob = new Bun.Glob(pagefindGlob());
    for (const path of ['daily/2026-04-26', 'guides/book', 'guides/book/chapter', 'notes/a/b', 'references/book']) {
      expect(glob.match(path + '/index.html')).toBe(true);
    }
    for (const path of ['index.html', 'slides/index.html', 'notes/index.html', 'guides/index.html',
      'daily/index.html', 'references/index.html', 'decisions/index.html', 'slides/talk/index.html']) {
      expect(glob.match(path)).toBe(false);
    }
  });
});

describe('assertCoversTypes', () => {
  const every = Object.fromEntries(COLLECTIONS.map(c => [c.type, true]));

  it('accepts a table with exactly the registry types', () => {
    expect(() => assertCoversTypes(every, 'table')).not.toThrow();
  });

  it('names what is missing and what it does not know', () => {
    const { note, ...rest } = every;
    expect(() => assertCoversTypes({ ...rest, bookmark: true }, 'the table'))
      .toThrow('the table must cover every content type: missing note, unknown bookmark');
  });
});
