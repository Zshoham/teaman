import { CLIENT_DIAGRAM_LANGUAGES } from '../lib/diagram-kinds.mjs';

const blocks = ['.diagram-scroll', ...CLIENT_DIAGRAM_LANGUAGES.map(lang => `pre.${lang}`)];

function showDiagram(box: HTMLElement, svg: SVGSVGElement) {
  const dialog = document.createElement('dialog');
  dialog.className = 'diagram-viewer';
  dialog.setAttribute('aria-label', 'Expanded diagram');
  dialog.innerHTML = `
    <div class="diagram-controls">
      <button type="button" aria-label="Zoom out" title="Zoom out (−)">−</button>
      <output aria-label="Zoom level"></output>
      <button type="button" aria-label="Zoom in" title="Zoom in (+)">+</button>
      <button type="button" title="Fit to screen (0)">Fit</button>
      <button type="button" aria-label="Close diagram" title="Close diagram (Esc)" autofocus>×</button>
    </div>
    <div class="prose"></div>`;
  const [minus, plus, fit, close] = dialog.querySelectorAll('button');
  const level = dialog.querySelector('output')!;

  // Keep the original SVG, its local paint/marker IDs and the client
  // renderer's themed container together. Hold the article's place meanwhile.
  const slot = document.createElement('div');
  const scroll = box.scrollLeft;
  slot.style.height = `${box.offsetHeight}px`;
  slot.style.margin = getComputedStyle(box).margin;

  // CSS may constrain a 1200px drawing to a 680px column. Preserve its
  // intrinsic coordinate space when synthesizing a missing viewBox.
  const needsViewBox = !svg.hasAttribute('viewBox');
  if (needsViewBox) {
    const bounds = svg.getBoundingClientRect();
    const dimension = (length: SVGLength, fallback: number) =>
      length.unitType !== SVGLength.SVG_LENGTHTYPE_PERCENTAGE && length.value > 0
        ? length.value : fallback;
    const w = dimension(svg.width.baseVal, bounds.width);
    const h = dimension(svg.height.baseVal, bounds.height);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  box.replaceWith(slot);
  dialog.querySelector('.prose')!.append(box);
  document.body.append(dialog);
  const { width, height } = svg.viewBox.baseVal;
  dialog.style.setProperty('--diagram-ratio', String(width / height));

  let zoom = 1;
  function setZoom(next: number) {
    // Preserve the point at the center of the viewport across magnifications.
    const x = (box.scrollLeft + box.clientWidth / 2) / box.scrollWidth;
    const y = (box.scrollTop + box.clientHeight / 2) / box.scrollHeight;
    zoom = Math.max(0.5, Math.min(8, next));
    dialog.style.setProperty('--diagram-zoom', String(zoom));
    level.value = `${Math.round(zoom * 100)}%`;
    minus.disabled = zoom === 0.5;
    plus.disabled = zoom === 8;
    box.scrollLeft = box.scrollWidth * x - box.clientWidth / 2;
    box.scrollTop = box.scrollHeight * y - box.clientHeight / 2;
  }
  minus.onclick = () => setZoom(zoom / 1.5);
  plus.onclick = () => setZoom(zoom * 1.5);
  fit.onclick = () => setZoom(1);
  close.onclick = () => dialog.close();
  dialog.onkeydown = event => {
    event.stopPropagation();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === '+' || event.key === '=') plus.click();
    if (event.key === '-') minus.click();
    if (event.key === '0') fit.click();
  };

  const restore = () => {
    window.removeEventListener('beforeprint', restore);
    if (needsViewBox) svg.removeAttribute('viewBox');
    slot.replaceWith(box);
    box.scrollLeft = scroll;
    dialog.remove();
  };
  window.addEventListener('beforeprint', restore);
  dialog.onclose = restore;
  dialog.showModal();
  setZoom(1);
}

function updateEdges(box: HTMLElement) {
  box.toggleAttribute('data-fade-left', box.scrollLeft > 1);
  box.toggleAttribute('data-fade-right', box.scrollWidth - box.clientWidth - box.scrollLeft > 1);
}

function enhance(box: HTMLElement) {
  const expand = document.createElement('button');
  expand.type = 'button';
  expand.className = 'diagram-expand';
  expand.title = 'Expand diagram';
  expand.setAttribute('aria-label', 'Expand diagram');
  expand.setAttribute('aria-haspopup', 'dialog');
  expand.innerHTML = `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    <path d="M14 4h6v6m0-6-6 6M4 14v6h6m-6 0 6-6"/>
  </svg>`;
  box.before(expand);
  const drawing = () => box.querySelector<SVGSVGElement>(':scope > svg');
  expand.onclick = () => {
    const svg = drawing();
    if (svg) showDiagram(box, svg);
  };

  function measure() {
    if (box.closest('.diagram-viewer')) return;
    const svg = drawing();
    expand.hidden = !svg;
    if (!svg || !box.clientWidth) return;
    // Measure with the normal legibility floor, then let the picture shrink
    // a little if this avoids scrolling for just the last sliver of a label.
    box.removeAttribute('data-diagram-fit');
    const overflow = box.scrollWidth / box.clientWidth;
    box.toggleAttribute('data-diagram-fit', overflow > 1 && overflow <= 1.15);
    updateEdges(box);
  }

  box.addEventListener('scroll', () => updateEdges(box));
  new ResizeObserver(measure).observe(box);
  // Client renderers replace the SVG after loading, and again on theme change.
  if (box.matches('pre')) new MutationObserver(measure).observe(box, { childList: true });
  expand.hidden = !drawing();
}

export function initDiagramViewer() {
  document.querySelectorAll<HTMLElement>(`.prose :is(${blocks.join(',')})`).forEach(enhance);
}
