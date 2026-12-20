# teaman

A static site generator for Obsidian vaults. `teaman` is an installable Astro
**engine**; your vault stays pure data — content plus a `teaman.config.js` — and
you build it with one command:

```sh
bunx @zshoham/teaman build ~/vaults/my-notes      # → ~/vaults/my-notes/dist
bunx @zshoham/teaman dev   ~/vaults/my-notes      # live preview
```

teaman runs on [Bun](https://bun.sh) (≥ 1.4); it does not run on Node. It is
published to the public npm registry as **`@zshoham/teaman`** — no auth needed
to install. Tagged releases ship as `latest`; every `main` commit also publishes
a prerelease under the `dev` tag (`bunx @zshoham/teaman@dev`).

No Bun? Each [GitHub release](https://github.com/Zshoham/teaman/releases) also
ships a [single-file binary](#single-file-binary) with everything inside.

The vault never contains engine source, only:

```
my-vault/
  teaman.config.js     # site identity + theme (see below)
  notes/    *.md        # evergreen notes (wiki-links, callouts, mermaid, plantuml, tikz, typst, d2)
  references/           # long-form references: one .md or one SUMMARY.md book per page
    system.md
    language/SUMMARY.md + ordered chapter files
  guides/   <slug>/SUMMARY.md + chapters   # tag the guide in SUMMARY.md frontmatter
  slides/   *.md        # Slidev decks
  dailies/  YYYY-MM-DD.md
  decisions/ adr-NNNN.md # architecture decision records (timeline at /decisions/)
  public/   …           # optional static passthrough (logo, images)
```

Run `bunx @zshoham/teaman init my-vault` to scaffold the config and content dirs.

Every content kind gets its own index — `/notes/`, `/references/`, `/guides/`,
`/slides/`, `/daily/`, `/decisions/` — and the header links the ones your vault actually
has, so a vault with no decks never shows a `slides` link. `/` stays the
combined feed across all of them.

The home feed opens with a “Latest updates” heading. On phones, configured
quick links collapse into a “Quick links” panel to leave room for entries;
larger screens retain the quick-link grid. The header uses two rows on phones
and keeps content sections in the Browse menu until the full navigation fits.

The home feed and the notes, references, guides, and slides indexes keep their
filters, sort order, and expanded result count in the URL. Copy the address to
share a filtered view; refreshing or returning from an article restores it.
For example, `/notes/?tag=tools&sort=asc` shows that tag oldest-first. Multiple
selected tags use repeated `tag` parameters. An empty result offers **Clear
filters** to return to the collection.

**Markdown source.** Notes, guide chapters, daily entries, and decision records
offer a **Source** button aligned to the right of their metadata or tags. It
opens a Markdown viewer with a **Download Markdown** action that serves the
original file, including frontmatter. Source files follow the same publication
rules as their pages. References have no Source button; they offer a PDF instead.

Each `decisions/adr-NNNN.md` is one Architecture Decision Record: frontmatter
carries `title`, `date`, `status` (`accepted` | `proposed` | `superseded`), optional
`tags`, a one-line `summary`, and optional `supersedes` / `supersededBy` (the `NNNN`
of a related ADR); the body holds the prose (Context / Decision / Consequences). They
render as a filterable timeline at `/decisions/` and also appear in the home feed.

**Drafts.** Anything with `draft: true` in its frontmatter stays off the site —
out of pages, feeds, navigation, search, and wiki-link targets — and so does
anything under an `_`-prefixed file or folder (`notes/_templates/`,
`slides/_wip.md`). On a guide's `SUMMARY.md` or a reference book's, `draft`
hides the whole guide or book; on a guide chapter, just that chapter. Tags may
be written as a list or as `tags: a, b` on any file.

**URLs and wiki-links.** A page's URL is its path under the content directory,
slugged per segment: `notes/Team Rituals/Shipping Cadence.md` is served at
`/notes/team-rituals/shipping-cadence/`. Notes, standalone references, and decks
can set `slug:` in frontmatter to replace that (used verbatim); guides, dailies,
and decisions ignore it, because their path or filename decides where they show.

`[[name]]` and `[[name|label]]` link to any page the site renders, resolved the
way Obsidian resolves them: by file name, case-insensitively, or by a trailing
path (`[[decisions/adr-0002]]`) when a name is ambiguous. Ties go to the file in
the linking note's folder, then the shortest path. A note, standalone
reference, or deck links to its page; a reference-book chapter to its section of
the book; a guide chapter to its chapter (`[[<guide folder>]]` to the guide); a
daily (`[[2026-03-12]]`) to its day on the week page; an ADR (`[[adr-0002]]`)
to its record. Heading fragments (`[[note#Heading]]`) are dropped — links
address pages. An unresolved link renders as dimmed text rather than a dead
link, and `teaman doctor` lists it, along with ambiguous links and links that
only match by the older slug rule (`[[shipping-cadence]]` for
`Shipping Cadence.md`).

`![[diagram.png]]` embeds an image found the same way — by file name anywhere
in the vault, same folder first — with `|alt text` or an Obsidian size
(`|300`, `|300x200`) after the pipe; `.svg` embeds are inlined like any SVG
image. Notes cannot be embedded: `![[Some Note]]` (and an embed naming an
image the vault doesn't have) fails `teaman doctor` and the build — link the
note with `[[Some Note]]` instead.

`![[visualization.html]]` embeds an interactive page: a self-contained `.html`
file (CSS and JavaScript inline) found the same way, rendered in a sandboxed
frame that runs its scripts but cannot touch the site. After the pipe, a number
fixes the frame's height (`|560`, `|800x560` also caps the width) and anything
else titles it; a `#fragment` or `?query` after the file name is passed to the
page. Built pages serve the file from `<base>embeds/<vault path>`. The same
embed works on a slide. An embed can follow the site's light/dark toggle and
size its own frame by listening for `{ type: 'teaman:theme', theme }` and
posting `{ type: 'teaman:ready' }` / `{ type: 'teaman:resize', height }` to
its parent — the bundled vault's interactive `attachments/solar-system.html`
and self-playing `attachments/bgp.html` both do the first two. A reference PDF shows a labelled placeholder in its place.

References can be authored in either of two additive forms:

- `references/system.md` is one standalone document at `/references/system/`.
- `references/rust/SUMMARY.md` is an mdBook-style multi-file document at
  `/references/rust/`. The Markdown links in `SUMMARY.md` define chapter order
  and nesting; only listed chapters are assembled. A chapter may live in a
  nested directory, and its relative `.md` links become in-page jumps, so an
  existing book can be copied in without flattening it.

Frontmatter lives on the standalone file or, for a book, on `SUMMARY.md`. It
matches a regular note (`title`, `date`, `tags`, `draft`) and adds an optional
one-line `summary`; without `title`, the `#` heading that opens it supplies it. The page
renders a sticky table of contents from the complete assembled outline, tracks
the current section and reading progress, and lets the reader search the entire
reference; results identify the exact sections that contain the phrase. Chapter
heading IDs and reference-style links are isolated so repeated names such as
“Syntax” remain unambiguous. mdBook fence annotations such as `rust,ignore` are
normalized for highlighting, and Rust Reference rule labels such as
`r[items.functions]` become navigable anchors. On small screens a sticky
“Contents & search” control stays below the site header, shows the current
section, and opens the document navigation panel.
Choosing a section closes the panel; Escape closes it and returns focus to
the control.

Every publishable reference also gets one `reference.pdf` beside its HTML page;
a multi-file reference produces one PDF containing every listed chapter in
`SUMMARY.md` order.

The bundled `example/references/rust-reference/` is the actual 120-chapter
[Rust Reference source](https://github.com/rust-lang/reference), pinned to the
revision recorded in its `UPSTREAM.txt`; it exercises this book path in the
production build and browser tests rather than relying on a reduced fixture.
The normal build converts common Markdown (headings, emphasis, links, lists,
quotes, Obsidian callouts, tables, code, and local images) to Typst and applies
the engine's bundled `resources/reference-template.typ`; vaults do not carry a
template or compiler. Mermaid and PlantUML fences render to print-friendly SVG
with the same bundled engines used by the site, while TikZ, Typst, and D2 fences
reuse the build-time SVG pipeline. Local PDF images resolve note-relative,
then from the vault root, then `public/`; Obsidian `![[diagram.svg]]` embeds
resolve by name anywhere in the vault, as on the site. A wiki-link to a
section of the same reference jumps there in the PDF; any other wiki-link
keeps its text in a dotted, muted style. A missing image or failed diagram becomes a visible
fallback instead of failing the whole PDF. Draft references produce neither a
page nor a PDF.

**Mermaid fences render with [Pele](https://github.com/obsidianmd/pele).** Site
pages load the renderer only when they contain a Mermaid fence. Diagram colors
follow the vault's theme tokens without re-rendering when the theme changes.
Reference PDFs use the same renderer with a fixed light palette. Pele accepts
Mermaid syntax but uses its own layout and appearance; Slidev decks continue
to use Slidev's built-in Mermaid renderer.

**SVG images are inlined and theme-aware.** A markdown image pointing at a local
`.svg` (`![alt](attachments/diagram.svg)`) is inlined into the page at build
time, so `currentColor` and theme tokens like `var(--primary)` resolve against
the site theme and the graphic follows the light/dark toggle. Give tokens
fallbacks (`fill="var(--primary, #a4551c)"`) so the file still renders on its
own. The file can live anywhere in the vault: relative paths resolve against
the note's directory first, then the vault root, then `public/`. Remote URLs
and other image formats stay plain `<img>` (put those in `public/`). The alt
text renders as a visible caption under a standalone image (and as the hover
tooltip + accessible name); an empty alt marks the graphic decorative.

**TikZ and Typst compile to SVG at build time.** A ` ```tikz ` fence runs
through a WASM TeX engine (the same one the Obsidian TikZJax plugin uses — no
local LaTeX install needed; write what goes between the `document` tags,
usually just the `tikzpicture` environment) and a ` ```typst ` fence through
the native Typst compiler (the page auto-sizes to the content unless you `#set
page(...)` yourself). Both render as inline SVG with black ink rewritten to
`currentColor`. Embedded CSS adapts explicit colors for dark mode by mirroring
their lightness while preserving hue and transparency, so pale panels stay
readable behind light labels. The SVG follows the site's light/dark toggle
without recompiling; viewed on its own, it follows system preference. Print
and reference PDFs use the light palette. Renders are cached by content hash (`.diagram-cache/` in the engine —
disposable), so only new or edited diagrams pay the compiler; a fence that
fails to compile shows a quiet error notice in place and warns during the
build instead of failing it.

**D2 also compiles at build time.** Write a `d2` fence such as:

```d2
client -> server -> database
```

The bundled D2 WASM engine uses the open-source **TALA** layout by default;
no system D2 install or license key is needed. To use another layout, add
`vars: { d2-config: { layout-engine: elk } }` (or `dagre`) inside the fence.
A diagram that picks no D2 theme takes the page's colours, like TikZ and Typst:
no canvas, ink in the text colour, fills tinted from it, switching with the
site toggle (or the system preference when viewed on its own). Set `theme-id`
and/or `dark-theme-id` inside `vars.d2-config` to use D2's own palettes instead
(the dark one defaults to `200`); explicit D2 style colors remain
author-controlled. Print and reference PDFs use D2's light palette.
It shares the diagram cache and visible error fallback above,
and works in reference PDFs and as SVG attachments in Confluence sync.
Fences are self-contained: imports from vault files are not supported.

To [animate D2 boards](https://www.d2lang.com/tour/animation/), set a positive
`animate-interval` inside the fence. The SVG loops through the boards (steps,
scenarios, and layers) without client-side JavaScript. For example, this shows
the request first, then adds the database connection after two seconds.

```d2
vars: { d2-config: { animate-interval: 2s; animate-duration: 400ms } }
client -> server
steps: {
  store: { server -> database }
}
```

`animate-duration` sets the transition time. Set `animate-progress: false`
to hide the progress bar. Print, reference PDFs, and static SVG viewers show
the final board. Readers who prefer reduced motion also see the final board.
With an explicit D2 theme, each board has its own background size. If the
diagram grows, the page background may show around the smaller boards.
For motion on a single board, use `client -> server: { style.animated: true }`
without an interval.

## Commands

| Command | What it does |
|---|---|
| `teaman build [vault]` | Build to `<vault>/dist` (or `--out DIR`). Runs Astro + Typst PDFs + Slidev + Pagefind. |
| `teaman dev [vault]` | Live Astro dev server. |
| `teaman preview [vault]` | Serve a previously built site. |
| `teaman init [vault]` | Scaffold `teaman.config.js` + content dirs. |
| `teaman doctor [vault]` | Validate config and lint content **without** building. Exits non-zero on problems — gate CI with it. |
| `teaman sync-confluence [vault]` | Publish vault markdown to Confluence Server/Data Center. Dry-run by default; pass `--apply` to write. |

Options: `--out <dir>`, `--base <path>` (e.g. `/my-site/` for sub-path hosting),
`--port <n>` and `--host [addr]` (dev/preview — bare `--host` serves on every
interface, which is what makes the server reachable from outside a container or
VM). `[vault]` defaults to the current directory.

`sync-confluence` takes its own flags (run `teaman sync-confluence --help`);
the essentials are `[vault]` (the current directory by default, as for every
command; `--content-dir <vault>` also works), `--base-url`, credentials
(`--user`/`--token` or `--pat`), and `--roots folder=pageId,…` (content
folders only — `notes`, `guides`, …). Each can also come from a `CONFLUENCE_*`
env var. It syncs exactly what the site publishes, titled as the site titles
it: drafts, `_`-prefixed paths, and `SUMMARY.md` indexes stay behind, a guide
chapter is titled by its `SUMMARY.md` entry, and a guide's or reference
book's folder page by the book's title. Local images resolve the same way
the site build does (note's directory, then the vault root, then `public/`)
and upload as attachments; since Confluence Server/DC won't preview `.svg` ones
inline, `--svg-macro <name>` (e.g. the stock `html` macro) inlines the svg
markup into that macro instead. ` ```tikz `/` ```typst ` fences compile to
svg during the sync (sharing the site build's diagram cache) and then sync
the same way; a fence that fails to compile syncs as a labeled source block.

## Single-file binary

One executable with the Bun runtime, the engine, and its whole toolchain
(Typst, Slidev, Pagefind) inside, so a machine needs no Bun, Node, or npm. Every
command works — `init`, `build`, `dev`, `preview`, `doctor`, `sync-confluence`:

```sh
./teaman-linux-x64 init my-vault
./teaman-linux-x64 build my-vault
```

Download the one for your platform from the
[releases](https://github.com/Zshoham/teaman/releases): `teaman-linux-x64`,
`teaman-linux-arm64`, `teaman-darwin-arm64`, `teaman-darwin-x64`, or
`teaman-win32-x64.exe`. The Linux binaries need glibc (not Alpine/musl).

The first run unpacks the engine (~900 MB, a few seconds) into a per-version
cache dir; later runs start straight from it. That dir is
`$XDG_CACHE_HOME/teaman` (or `~/.cache/teaman`) on Linux,
`~/Library/Caches/teaman` on macOS, `%LOCALAPPDATA%\teaman` on Windows, or
`$TEAMAN_CACHE_DIR` if set. Each binary gets its own `engine-<version>-<id>`
there — delete the ones for versions you no longer use.

The macOS binaries are ad-hoc signed but not notarized, so one downloaded
through a browser is quarantined: clear it once with
`xattr -d com.apple.quarantine teaman-darwin-arm64` before the first run.

To build one yourself (any target builds on any host):

```sh
bun run build:binary                                        # this platform → dist-bin/
bun scripts/build-binary.mjs --target bun-darwin-arm64      # or any other target
```

## Config — `teaman.config.js`

Pure data, default-exported (the CLI serializes it). All fields are optional
except `brand`; omitted fields fall back to engine defaults. The `hero` block
is no longer rendered (the home page starts directly at the feed) but is kept
for backwards compatibility — new vaults can omit it.

```js
export default {
  engine: '^1.0',               // engine semver range this vault targets
  brand: 'my.vault',
  tagline: 'a working garden',
  logo: 'assets/logo.svg',      // relative to vault, then vault/public, then engine default
  hero: {
    eyebrow: 'an open notebook',
    title: 'Notes & slides<br/><em>from a working vault.</em>',  // inline HTML ok
    description: 'A thin public window onto an Obsidian vault.',
  },
  footerNote: 'made slowly',
  links: [                       // quick-link tiles, bento grid above the home feed
    { label: 'Obsidian', url: 'https://obsidian.md', description: 'The app this vault lives in.', icon: 'book' },
    { label: 'repo', url: 'https://github.com/me/vault', icon: 'github' },
  ],                             // `icon`: curated lucide set or any string (emoji ok).
                                 // card size *and* treatment are auto-computed from
                                 // content + count; links with no description leave
                                 // the grid and render as chips beneath it.
  smartLinks: {                 // extra hosts rendered as service chips in prose
    gitlab: ['gitlab.acme.io'], // (*.atlassian.net + gitlab.com work out of the box)
    jira: ['jira.acme.io'],
  },
  theme: {                      // CSS-var overrides (the entire styling surface)
    '--primary': 'oklch(0.67 0.14 48)',
    '--radius': '0.5rem',
  },
  slides: {                     // project-wide Slidev styling (all optional)
    logo: 'assets/logo.svg',    // shown at the bottom-right of every slide
    primary: 'oklch(0.62 0.15 48)',
    secondary: 'oklch(0.58 0.05 196)',
    footer: true,               // show the footer logo (default true)
  },
};
```

### Smart links

Links to Jira, Confluence and GitLab in note prose render as a chip instead of a
plain underline: a tinted stub carrying the ref parsed out of the URL, then the
link's own text.

| You write | You get |
|---|---|
| `[Rewrite the path](…/browse/PLAT-412)` | `PLAT-412 │ Rewrite the path` |
| `<…/wiki/spaces/ENG/pages/1/Cache+Strategy>` | `ENG │ Cache Strategy` |
| `[Drop the layer](…/-/merge_requests/284)` | `!284 │ Drop the layer` |
| `<…/-/issues/77>` | `platform/api#77` |
| `<…/-/commit/a1b2c3d4>` | `platform/api@a1b2c3d` |
| `<…/-/blob/main/src/cache.ts>` | `api/src/cache.ts` |

A link with no text of its own (a bare URL or an autolink) shows the
fully-qualified ref, since nothing else supplies the context; a labelled link
shows the short one. Confluence is the exception — its page title is recoverable
from the URL slug, so even a bare link gets a readable tail.

Everything is derived from the href alone: no API calls, no tokens, nothing
fetched at build time. Atlassian Cloud (`*.atlassian.net`) and `gitlab.com` are
recognised by default; `smartLinks` adds self-hosted instances (GitLab CE/EE,
Jira Data Center) and **extends** the defaults rather than replacing them. The
three service hues are theme tokens like any other — `--sv-jira`,
`--sv-confluence`, `--sv-gitlab` — so a vault can retune them via `theme`.

### Theming

`theme` is the **only** per-vault styling surface — a map of CSS custom
properties layered onto `:root`. There are no per-vault component or CSS files,
which is what lets engine upgrades land without a merge. Token names mirror
`:root` in `src/styles/global.css` (e.g. `--primary`, `--background`,
`--foreground`, `--border`, `--radius`, `--accent`). Unknown tokens are simply
unused; `teaman doctor` flags them.

### Slides

Every Slidev deck in `slides/` is built with the engine's bundled theme
(`resources/slidev-theme-teaman/`) — Source Serif 4 display, Inter body, JetBrains Mono
code, one warm accent, matching the site. You don't set a `theme:` in any deck;
the build applies it to all of them. The only knobs are project-wide, under
`slides`:

- `logo` — a mark shown in the bottom-right corner of every slide (resolved like
  `logo`: vault `public/`, then the vault root). Omit for none.
- `primary` / `secondary` — accent colors (any CSS color). Defaults match the
  site's warm accent.
- `footer` — show the footer logo (default `true`); set `false` to hide it.

These flow into the theme at build time, so decks stay pure content.

`![[visualization.html]]` on a slide embeds an interactive page exactly as on
the site (see wiki-links above), at a fixed height — 360px, or the `|height`
you give — since a slide is a fixed canvas.

## Versioning & upgrades

Because the vault is pure data, upgrading the engine is changing **one number**.

- **Pin via `engine`.** Put a semver range (`'^1.0'`, `'~1.0.2'`) in your config.
  Every `teaman` run compares it to the running engine and **warns on mismatch**.
  With the bunx model there's no lockfile, so pin tightly for byte-stable rebuilds
  (e.g. CI: `bunx @zshoham/teaman@1.0.2 build`). Built pages carry
  `<meta name="generator" content="teaman X.Y.Z">` for after-the-fact debugging.
- **Semver contract** — *patch*: fixes/dep bumps, always safe. *minor*: new
  optional config keys, content types, theme tokens — old configs keep working.
  *major*: a config key removed/renamed, frontmatter schema tightened, or URL
  structure changed — see [MIGRATING.md](./MIGRATING.md).
- **`teaman doctor`** after any bump validates your config against the engine's
  schema and lints content, so you get a warn-then-fix path instead of a broken
  build.

## Developing the engine

This repo *is* the engine: the Astro app, CLI, and build scripts live at the repo
root, plus a bundled example vault in `example/`. Work from the repo root:

```sh
bun install
bun run dev      # serves the bundled example/ vault
bun run build    # writes ./public
bun run test:doctor # Vitest 5 measures test configuration performance
bun run test     # vitest unit suite (on Bun)
```

The engine reads the vault, output, base, config, and static dir from
`TEAMAN_VAULT` / `TEAMAN_OUT` / `TEAMAN_BASE` / `TEAMAN_CONFIG` / `TEAMAN_PUBLIC`;
when unset it falls back to the bundled `example/` → `public/`, which is why the
plain package scripts and tests work in place.

React Compiler runs through Astro's Oxc integration in annotation mode.
`EntryFilterBar` and `AdrTimeline` opt in with a function-level `'use memo'`
directive; other components keep their existing behavior. Compiler diagnostics
are enabled, and unit tests verify these islands produce memoized output without
bailing out. Keep explicit memoization where generated output does not cache an
expensive calculation, including the ADR filtering and grouping. The reference
reader's custom TOC comparator and ReUI filters remain outside this rollout.

### Building & previewing the current vault

The `bun run dev` above serves `example/` straight through Astro, which is the
fastest inner loop. To exercise the **full CLI path** — config serialization,
Slidev, Pagefind, the `engine` version check — against the bundled vault before
publishing or cutting a release, drive the local `bin` directly:

The bundled vault lives at the repo root (`example/`). Pass the wrong path and the
CLI warns `no content dirs found` but still builds — you get the home page with
**zero notes**, which is the usual cause of an empty preview.

```sh
bun install
bun bin/teaman.mjs build ./example      # → example/dist (Astro + Typst PDFs + Slidev + Pagefind)
bun bin/teaman.mjs preview ./example     # serve example/dist as it'll ship
```

`bun bin/teaman.mjs dev ./example` is the CLI equivalent of `bun run dev`, and
`bun bin/teaman.mjs doctor ./example` validates `example/teaman.config.js` and
lints the notes without building. Add `--out <dir>`, `--base /sub-path/`, or
`--port <n>` to mirror a specific deploy target. `example/dist` is throwaway —
delete it between runs if you want a clean build.

To test the CLI exactly as a consumer would get it (from the packaged tarball
rather than the working tree), pack it and install the tarball into a scratch
project (`bunx` cannot run a tarball directly):

```sh
bun pm pack --destination /tmp/try             # → /tmp/try/zshoham-teaman-<version>.tgz
cd /tmp/try && bun add ./zshoham-teaman-*.tgz
bunx teaman build ~/Dev/teaman/example         # same as a published `bunx @zshoham/teaman`
```

`bun run test:integration` automates exactly this — pack, install the tarball into
a throwaway project outside the repo, build the `example/` vault, and assert the
output. It's the only check that catches packaging bugs (an incomplete `files`
list, a runtime dep stranded in `devDependencies`), so it runs as its own CI job.
