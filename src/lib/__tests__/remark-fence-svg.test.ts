import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { remarkDiagramFences, classifySvg } from '../remark-fence-svg.mjs';

// Minimal mdast-compatible node factories (see remark-mermaid.test.ts).
const code = (lang: string | null, value: string) => ({ type: 'code', lang, value });

let cacheDir: string;
beforeEach(() => {
  cacheDir = mkdtempSync(join(tmpdir(), 'teaman-fence-'));
});
afterEach(() => {
  rmSync(cacheDir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

async function run(children: object[], compilers: object) {
  const tree = { type: 'root', children: [...children] };
  await remarkDiagramFences({ cacheDir, compilers })(tree as any);
  return tree.children as any[];
}

describe('remarkDiagramFences', () => {
  const FAKE_SVG = '<svg viewBox="0 0 1 1" stroke="#000" fill="black"><path d="M0 0"/></svg>';

  it('replaces a tikz fence with theme-adapted, classified inline svg', async () => {
    const tikz = vi.fn(async () => FAKE_SVG);
    const [node] = await run([code('tikz', '\\draw (0,0);')], { tikz });
    expect(node.type).toBe('html');
    expect(node.value).toMatch(/^<div class="diagram-scroll"><svg[^>]*class="[^"]*content-svg tikz-svg"/);
    expect(node.value.endsWith('</svg></div>')).toBe(true);
    expect(node.value).toContain('stroke="currentColor"');
    expect(node.value).toContain('fill="currentColor"');
    expect(tikz).toHaveBeenCalledWith('\\draw (0,0);');
  });

  it('caches by source hash: identical fences compile once, edits recompile', async () => {
    const tikz = vi.fn(async () => FAKE_SVG);
    await run([code('tikz', 'same')], { tikz });
    const [fromCache] = await run([code('tikz', 'same')], { tikz });
    expect(tikz).toHaveBeenCalledTimes(1);
    expect(fromCache.value).toContain('content-svg tikz-svg');

    await run([code('tikz', 'edited')], { tikz });
    expect(tikz).toHaveBeenCalledTimes(2);
  });

  it('renders a visible notice and warns when the compiler fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const typst = vi.fn(async () => {
      throw new Error('expected expression, found <eof>\nmore log lines');
    });
    const [node] = await run([code('typst', '$ broken')], { typst });
    expect(node.type).toBe('html');
    expect(node.value).toContain('class="diagram-error"');
    expect(node.value).toContain('typst diagram could not be rendered.');
    expect(node.value).toContain('expected expression, found &lt;eof&gt;');
    expect(node.value).not.toContain('more log lines');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('typst fence failed'));
  });

  it('treats a compiler result without an <svg> root as a failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const tikz = vi.fn(async () => 'This is TeX, Version 3.14');
    const [node] = await run([code('tikz', 'x')], { tikz });
    expect(node.value).toContain('diagram-error');
    expect(warn).toHaveBeenCalled();
  });

  it('leaves other fences and prose untouched', async () => {
    const js = code('js', 'const x = 1;');
    const prose = { type: 'paragraph', children: [{ type: 'text', value: 'tikz' }] };
    const [a, b] = await run([js, prose], { tikz: vi.fn() });
    expect(a).toBe(js);
    expect(b).toBe(prose);
  });

  it('transforms fences nested inside containers', async () => {
    const tikz = vi.fn(async () => FAKE_SVG);
    const [quote] = await run(
      [{ type: 'blockquote', children: [code('tikz', 'nested')] }],
      { tikz },
    );
    expect(quote.children[0].type).toBe('html');
  });
});

describe('classifySvg', () => {
  it('merges into an existing class and strips anything before <svg>', () => {
    const out = classifySvg('<?xml?><svg class="typst-doc" viewBox="0 0 1 1"/>', 'typst-svg')!;
    expect(out.startsWith('<svg')).toBe(true);
    expect(out).toContain('class="typst-doc content-svg typst-svg"');
  });

  it('returns null when there is no svg root', () => {
    expect(classifySvg('no svg here', 'tikz-svg')).toBeNull();
  });
});

// Real-compiler smoke tests: exercise the actual node-tikzjax / typst paths
// (including the document/page wrapping) that the fakes above bypass.
describe('real compilers', () => {
  const realCache = mkdtempSync(join(tmpdir(), 'teaman-fence-real-'));
  afterAll(() => rmSync(realCache, { recursive: true, force: true }));

  async function compile(lang: string, source: string) {
    const tree = { type: 'root', children: [code(lang, source)] };
    await remarkDiagramFences({ cacheDir: realCache })(tree as any);
    return (tree.children[0] as any);
  }

  it('d2: renders TALA offline even when PDF browser globals are present', async () => {
    vi.stubGlobal('window', {});
    try {
      const node = await compile('d2', 'client -> server -> database');
      expect(node.value).toContain('content-svg d2-svg');
      expect(node.value).toContain('data-d2-version="v0.12.0"');
      expect(node.value).toContain('client');
      expect(node.value).toContain('<path');
      expect(node.value).not.toContain('diagram-error');
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30_000);

  it('d2: a diagram that picks no theme takes the page palette on no canvas', async () => {
    const node = await compile('d2', 'a -> b');
    expect(node.value).toContain('data-teaman-palette="page"');
    // Ink follows the page; D2's own dark palette is not embedded.
    expect(node.value).toMatch(/@media screen\{[^]*fill:currentColor/);
    expect(node.value).not.toContain('#CDD6F4');
    // The canvas rect is gone; D2's literal light palette stays for the PDF.
    expect(node.value).not.toMatch(/<rect\b[^>]*class="\s*fill-N7"[^>]*stroke-width="0"/);
    expect(node.value).toMatch(/\.fill-N1\{fill:#0A0F25;?\}/);
  }, 30_000);

  it('d2: a positive interval exports every board and respects progress options', async () => {
    const node = await compile('d2', [
      'vars: { d2-config: { animate-interval: 1500ms; animate-progress: false } }',
      'client -> server',
      'steps: { store: { server -> database } }',
    ].join('\n'));
    expect(node.value).toContain('>database</text>');
    expect(node.value).toContain('data-d2-animation=');
    expect(node.value).toContain('3000ms steps(1,end) infinite');
    expect(node.value).not.toContain('d2-progress-');
    expect(node.value).not.toMatch(/<rect\b[^>]*class="\s*fill-N7"[^>]*stroke-width="0"/);
  }, 30_000);

  it('d2: without playback, renders only the root and keeps animated connections', async () => {
    const node = await compile('d2', [
      'client -> server: { style.animated: true }',
      'steps: { store: { server -> database } }',
    ].join('\n'));
    expect(node.value).toContain('animated-connection');
    expect(node.value).not.toContain('data-d2-animation=');
    expect(node.value).not.toContain('>database</text>');
  }, 30_000);

  it('d2: a chosen light theme keeps D2 palettes, with the default dark one', async () => {
    vi.stubGlobal('window', {});
    try {
      const node = await compile('d2', 'vars: { d2-config: { theme-id: 3 } }\na -> b');
      expect(node.value).not.toContain('data-teaman-palette');
      expect(node.value).toContain(':root[data-theme="dark"]');
      expect(node.value).toContain('#CDD6F4');
    } finally {
      vi.unstubAllGlobals();
    }
  }, 30_000);

  it('d2: honors an explicit dark theme and custom paint', async () => {
    const node = await compile('d2', 'vars: { d2-config: { dark-theme-id: 0 } }\na: { style.fill: "#abcdef" }');
    expect(node.value).toContain(':root[data-theme="dark"]');
    expect(node.value).not.toContain('#CDD6F4');
    expect(node.value).toContain('#abcdef');
  }, 30_000);

  it('d2: honors the layout engine specified by the author', async () => {
    const node = await compile('d2', 'vars: { d2-config: { layout-engine: elk } }\na -> b');
    expect(node.value).toContain('content-svg d2-svg');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const invalid = await compile('d2', 'vars: { d2-config: { layout-engine: nonexistent } }\na -> b');
    expect(invalid.value).toContain('d2 diagram could not be rendered');
    expect(warn).toHaveBeenCalled();
  }, 30_000);

  it('d2: shows an error for empty input instead of caching a blank diagram', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const node = await compile('d2', '');
    expect(node.value).toContain('d2 diagram could not be rendered');
    expect(node.value).not.toContain('content-svg');
  });

  it('typst: compiles math to a content-hugging svg', async () => {
    const node = await compile('typst', '$ x^2 + 1 $');
    expect(node.type).toBe('html');
    expect(node.value).toContain('content-svg typst-svg');
    // The auto page setup hugs the formula — nothing like an A4 canvas.
    const width = parseFloat(node.value.match(/width="([\d.]+)"/)![1]);
    expect(width).toBeLessThan(200);
  });

  it('tikz: compiles a picture through WASM TeX with theme-adapted ink', async () => {
    const node = await compile('tikz', '\\begin{tikzpicture}\\draw (0,0) circle (1);\\end{tikzpicture}');
    expect(node.type).toBe('html');
    expect(node.value).toMatch(/^<div class="diagram-scroll"><svg[^>]*class="[^"]*content-svg tikz-svg"/);
    expect(node.value.endsWith('</svg></div>')).toBe(true);
    expect(node.value).toContain('stroke="currentColor"');
  }, 90_000);
});

// The browser-rendered kinds are the same rewrite with a different fence
// name, so they are exercised as one parameterized suite.
describe.each([
  { lang: 'mermaid', source: 'graph TD\n  A --> B', escaped: 'graph TD\n  A --&gt; B' },
  { lang: 'plantuml', source: '@startuml\nA -> B\n@enduml', escaped: '@startuml\nA -&gt; B\n@enduml' },
])('remarkDiagramFences($lang)', ({ lang, source, escaped }) => {
  const compilers = { tikz: vi.fn() };

  it(`converts a ${lang} fence, nested or not, into a <pre class="${lang}"> for the browser`, async () => {
    const [top, quote] = await run([code(lang, source), { type: 'blockquote', children: [code(lang, source)] }], compilers);
    expect(top).toEqual({ type: 'html', value: `<pre class="${lang}">${escaped}</pre>` });
    expect(quote.children[0]).toEqual(top);
    expect(compilers.tikz).not.toHaveBeenCalled();
  });

  it('escapes HTML-special characters in the diagram source', async () => {
    const [node] = await run([code(lang, 'A --> B & "C" <d>')], compilers);
    expect(node.value).toBe(`<pre class="${lang}">A --&gt; B &amp; "C" &lt;d&gt;</pre>`);
  });

  it('leaves other and langless code fences untouched', async () => {
    const js = code('js', 'const x = 1;');
    const bare = code(null, lang);
    expect(await run([js, bare], compilers)).toEqual([js, bare]);
  });
});
