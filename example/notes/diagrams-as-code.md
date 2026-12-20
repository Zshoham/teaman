---
title: Diagrams as Code, Compiled at Build Time
tags: [tools, craft, meta]
date: 2026-05-06
---

# Diagrams as Code, Compiled at Build Time

Mermaid and PlantUML render in the browser, which is the right call for
sketches: the diagram follows the theme toggle live and costs the build
nothing. But some notation wants a real typesetter. TikZ needs TeX, Typst
needs its compiler — neither belongs in a visitor's browser tab.

So those compile once, at build time, into inline SVG. The ink is rewritten to
`currentColor` on the way through, and embedded CSS adapts colored fills and
strokes for dark mode. Even a TeX drawing follows the light/dark toggle without
recompiling. Standalone SVGs follow system preference; print keeps light colors.

## D2

A `d2` fence compiles to SVG using the bundled WASM engine, with TALA's
architecture-oriented layout by default. No D2 executable or license key is
needed. The SVG takes the page's colours and switches with the site theme. Set
`theme-id` and `dark-theme-id` in `vars.d2-config` to use D2's own palettes.

```d2
direction: right
reader: Reader
engine: Teaman {
  markdown: Markdown
  diagrams: Diagrams
  markdown -> diagrams
}
site: Static site
reader -> engine.markdown: writes
engine.diagrams -> site: builds
site -> reader: reads
```

To choose a different layout, include `vars: { d2-config: { layout-engine: elk } }`
in the fence (`dagre` is also available). Fences are self-contained; file imports
are not loaded from the vault.

### Animated steps

Follow a note from draft to publication. Each step adds a connection to the
previous board. The SVG loops on its own, with a short transition between
boards and a progress bar below.

```d2
vars: { d2-config: { animate-interval: 2s; animate-duration: 400ms } }
direction: right
Draft -> Review
steps: {
  publish: { Review -> Published }
  index: { Published -> Search }
}
```

## TikZ

A fence with the `tikz` language runs through a WASM TeX engine — the same one
the Obsidian TikZJax plugin uses, so a vault that renders in Obsidian renders
here without edits:

```tikz
\begin{tikzpicture}[very thick]
  \node (c) at (90:1.6)  {capture};
  \node (d) at (210:1.6) {distill};
  \node (p) at (330:1.6) {publish};
  \draw[->] (c) to[bend right=25] (d);
  \draw[->] (d) to[bend right=25] (p);
  \draw[->] (p) to[bend right=25] (c);
  \node at (0,0) {$n{+}1$};
\end{tikzpicture}
```

## Typst

A `typst` fence gets the same treatment from the Typst compiler, which makes it
the cheapest way to put real mathematics in a note:

```typst
#set page(width: auto, height: auto, margin: 2em)
#set text(font: "New Computer Modern", size: 11pt)

// Helper function to draw memory blocks
#let mem-block(name, color, height: 3.5em) = {
  rect(
    width: 100%,
    height: height,
    fill: color,
    stroke: 0.5pt + black,
    radius: 2pt,
    align(center + horizon)[*#name*]
  )
}

#align(center)[
  = Operating System RAM Allocation Map
  #v(1.5em)

  #grid(
    columns: (120pt, 300pt),
    gutter: 8pt,
    align: (right + horizon, center),
    
    // Kernel Space Section
    [Max Address `0xFFFFFFFF`], 
    mem-block("Memory-Mapped Device Drivers", rgb("e1bee7")),
    
    [], 
    mem-block("Interrupt Vectors (IDT/IVT)", rgb("ffcdd2")),

    [], 
    mem-block("Kernel Heap", rgb("fff9c4")),

    [], 
    mem-block("Kernel Task Stacks", rgb("c8e6c9")),

    [*KERNEL SPACE* \ (Ring 0)], 
    mem-block("Kernel Data Structures & Code", rgb("bbdefb")),

    // Kernel/User Boundary
    [Boundary], 
    v(0.5em) + line(length: 100%, stroke: 1.5pt + luma(100)) + v(0.5em),

    // User Space Section
    [*USER SPACE* \ (Ring 3)], 
    mem-block("User Space Process Stacks \ (Grows Downward)", rgb("f5f5f5")),

    [], 
    rect(width: 100%, height: 4em, fill: none, stroke: none)[
      #align(center + horizon)[
        #text(fill: luma(120))[↓ Dynamic / Unallocated Memory ↑]
      ]
    ],

    [], 
    mem-block("User Space Process Heaps \ (Grows Upward)", rgb("f5f5f5")),

    [Min Address `0x00000000`], 
    mem-block("User Space Code & Data (BSS, Text)", rgb("f5f5f5")),
  )
]
```

The claim in [[tools-for-thought]] holds here too: the tool earns its place by
surviving a boring Tuesday. A diagram you can diff in git, that rebuilds
byte-identical from a content hash, survives a great many boring Tuesdays.
