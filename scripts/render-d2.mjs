/** Isolated from jsdom globals installed by the reference PDF renderers. */
import { D2 } from '@d2lang/d2';

const source = await Bun.stdin.text();
if (!source.trim()) throw new Error('D2 diagram source is empty');
const d2 = new D2();
try {
  // Defaults the source's own vars.d2-config can override: TALA layout, and a
  // small pad, since a page-palette diagram has no canvas to frame.
  const result = await d2.compile(`vars: { d2-config: { layout-engine: tala; pad: 16 } }\n${source}`);
  const options = { ...result.renderOptions, noXMLTag: true };
  // D2.js defaults to the root board even with an animation interval.
  // Export the whole sequence only when the diagram opts into playback.
  if (options.animateInterval > 0) options.target = '*';
  // A diagram that picks no palette takes the page's: it renders in the
  // default theme, marked so themeD2Svg re-inks it from the site's tokens.
  // One that picks a theme keeps D2's palettes, with a dark one by default.
  const pagePalette = !options.themeID && options.darkThemeID == null
    && !options.themeOverrides && !options.darkThemeOverrides;
  if (!pagePalette) options.darkThemeID ??= 200;
  let svg = await d2.render(result.diagram, options);
  if (pagePalette && options.animateInterval > 0 && !options.animateProgressColor) {
    // D2 chooses black against its white canvas. Our canvas is transparent.
    svg = svg.replace(/(class="d2-progress-[^"]+"[^>]*style=")fill:#000000;/g, '$1fill:currentColor;');
  }
  process.stdout.write(pagePalette ? svg.replace(/^<svg\b/, '<svg data-teaman-palette="page"') : svg);
} catch (error) {
  process.stderr.write(String(error?.message ?? error));
  process.exitCode = 1;
} finally {
  await d2.dispose();
}
