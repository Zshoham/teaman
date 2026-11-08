/** Renders every diagram fence (`diagram-kinds.mjs`) in the site's Markdown.
 *
 *  A client kind (mermaid, plantuml) becomes a `<pre class="<lang>">` raw-HTML
 *  node, so Shiki leaves it alone and the matching client renderer
 *  (`src/scripts/<lang>.ts`) turns the definition into SVG in the browser —
 *  which keeps the build browser-free and lets diagrams follow the light/dark
 *  toggle. The renderers read the element's text content, so the source is
 *  HTML-escaped, not highlighted.
 *
 *  A build kind (tikz, typst, d2) compiles into inline SVG at build time:
 *  TikZ needs a TeX engine and Typst a real compiler — far too heavy to
 *  ship to the browser. So these render during the build: `node-tikzjax` (the
 *  same WASM TeX the Obsidian TikZJax plugin uses — no system LaTeX required)
 *  and `@myriaddreamin/typst-ts-node-compiler` (native Typst via napi). Theme
 *  reactivity lives in the SVG: inherited ink and embedded dark paint rules
 *  follow the site's theme without recompiling. D2 uses its bundled WASM
 *  engine with TALA; a diagram that picks no D2 theme is re-inked from the
 *  page's colours on a transparent canvas, one that picks a theme keeps D2's
 *  light/dark palettes.
 *
 *  Compiles are cached in `cacheDir` keyed by a hash of the source, so only
 *  new or edited diagrams pay the compiler cost (TikZ ≈ 1s each). The cache
 *  directory is disposable — delete it to force a full re-render. A fence that
 *  fails to compile renders a quiet visible notice (like a bad mermaid block)
 *  and warns on the console rather than failing the whole build. */
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { escapeHtml } from './html-escape.mjs';
import { replaceChildren } from './mdast-walk.mjs';
import { diagramScroll, svgRootOf, withSvgClass } from './svg-markup.mjs';
import { themeAdaptSvg, themeD2Svg } from './svg-theme.mjs';
import { BUILD_DIAGRAM_LANGUAGES, fenceDiagramKind } from './diagram-kinds.mjs';
export { themeAdaptSvg } from './svg-theme.mjs';

// Bump to invalidate every cached render (output format change, compiler
// option change, engine upgrade that should re-render).
const FORMAT_VERSION = 'v10-embedded-themes-2-d2-0.1.34-page-palette-pele-1.13.0';

// Trim to the root <svg> tag and merge our classes into it (`content-svg` for
// the shared prose sizing, plus a per-language class for targeted styling).
export function classifySvg(source, extraClass) {
  const svg = svgRootOf(source);
  return svg === null ? null : withSvgClass(svg, ['content-svg', extraClass]);
}

// ── compilers (lazy: only pages that actually carry a fence pay the import) ──

// One TeX-in-WASM run is heavy; serialize compiles so parallel page renders
// don't stack several engines in memory at once.
let tikzChain = Promise.resolve();
function compileTikz(source) {
  const job = async () => {
    const mod = (await import('node-tikzjax')).default;
    const tex2svg = typeof mod === 'function' ? mod : mod.default;
    // Authors write what goes between the document tags (usually just the
    // tikzpicture environment); wrap unless they provided the full document.
    const doc = /\\begin\{document\}/.test(source)
      ? source
      : `\\begin{document}\n${source}\n\\end{document}`;
    return tex2svg(doc, { showConsole: false });
  };
  const run = tikzChain.then(job, job);
  tikzChain = run.catch(() => {});
  return run;
}

let typstCompiler;
async function compileTypst(source) {
  const { NodeCompiler } = await import('@myriaddreamin/typst-ts-node-compiler');
  typstCompiler ??= NodeCompiler.create();
  // Typst defaults to an A4 page; diagrams and formulas want a canvas that
  // hugs the content. Skipped when the author sets the page themselves.
  const doc = /#set page\(/.test(source)
    ? source
    : `#set page(width: auto, height: auto, margin: 4pt)\n${source}`;
  const svg = typstCompiler.svg({ mainFileContent: doc });
  // The compiler memoizes every mainFileContent it has seen; evict old
  // entries so a long dev session doesn't grow without bound.
  typstCompiler.evictCache?.(10);
  return svg;
}

// Use a clean process: D2's Node worker detection depends on browser globals
// being absent, while Mermaid/PlantUML's PDF renderers install jsdom globals.
let d2Chain = Promise.resolve();
function compileD2(source) {
  const job = () => new Promise((resolve, reject) => {
    const child = execFile(process.execPath, [fileURLToPath(new URL('../../scripts/render-d2.mjs', import.meta.url))], {
      timeout: 60_000,
      maxBuffer: 16 * 1024 * 1024,
    }, (error, stdout, stderr) => {
      if (error) reject(new Error(stderr.trim() || error.message));
      else resolve(stdout);
    });
    child.stdin.on('error', error => {
      child.kill();
      reject(error);
    });
    child.stdin.end(source);
  });
  const run = d2Chain.then(job, job);
  d2Chain = run.catch(() => {});
  return run;
}

// One compiler per build diagram kind, and the theming its output needs: D2
// takes the page's palette or its own, the rest are adapted to inherit ink.
const DEFAULT_COMPILERS = { tikz: compileTikz, typst: compileTypst, d2: compileD2 };
const THEMES = { d2: themeD2Svg };

for (const lang of BUILD_DIAGRAM_LANGUAGES) {
  if (!DEFAULT_COMPILERS[lang]) throw new Error(`no build-time compiler for the ${lang} diagram kind`);
}

function cachePath(cacheDir, lang, source) {
  const hash = createHash('sha256')
    .update(`${FORMAT_VERSION}\0${lang}\0${source}`)
    .digest('hex')
    .slice(0, 16);
  return join(cacheDir, `${lang}-${hash}.svg`);
}

// Compile one fence to svg through the content-hash cache: theme-adapted,
// classified, persisted to `cacheDir` — so the site build and the Confluence
// sync share renders. Returns `{ svg, path }` (`path` is the cached file, for
// callers that need the render as a file, e.g. an attachment upload); throws
// when the compiler fails or produces no <svg> root.
export async function renderFenceSvg(lang, source, { cacheDir, compilers } = {}) {
  const compile = { ...DEFAULT_COMPILERS, ...compilers };
  const path = cachePath(cacheDir, lang, source);
  if (existsSync(path)) return { svg: readFileSync(path, 'utf8'), path };

  const rendered = await compile[lang](source);
  const svg = classifySvg((THEMES[lang] ?? themeAdaptSvg)(rendered), `${lang}-svg`);
  if (svg === null) throw new Error('compiler produced no <svg> root');
  mkdirSync(cacheDir, { recursive: true });
  writeFileSync(path, svg);
  return { svg, path };
}

// ── the plugin ───────────────────────────────────────────────────────────────
export function remarkDiagramFences({ cacheDir, compilers } = {}) {
  return async (tree) => {
    // Collect first, then compile: the transformer must be async and mdast
    // mutation during an async walk is easier to reason about in two phases.
    const fences = [];
    replaceChildren(tree, (node, parent, index) => {
      if (node.type !== 'code') return undefined;
      const kind = fenceDiagramKind(node.lang);
      if (kind?.render === 'client') {
        return { type: 'html', value: `<pre class="${kind.lang}">${escapeHtml(node.value)}</pre>` };
      }
      if (kind?.render !== 'build') return undefined;
      fences.push({ parent, index, lang: kind.lang, source: node.value });
      return null;
    });

    for (const { parent, index, lang, source } of fences) {
      try {
        const { svg } = await renderFenceSvg(lang, source, { cacheDir, compilers });
        parent.children[index] = { type: 'html', value: diagramScroll(svg) };
      } catch (error) {
        const reason = String(error?.message ?? error).split('\n')[0].slice(0, 300);
        console.warn(`[teaman] ${lang} fence failed to compile: ${reason}`);
        parent.children[index] = {
          type: 'html',
          value: `<pre class="diagram-error">${lang} diagram could not be rendered.\n${escapeHtml(reason)}</pre>`,
        };
      }
    }
  };
}
