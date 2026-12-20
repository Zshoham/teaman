import { readerLinkClass } from "@/components/reader-link";
import { chapterHref, type Guide } from "@/lib/guides";
import { cn } from "@/lib/utils";

interface Props {
  guide: Guide;
  currentSlug: string;
}

export function GuideTOC({ guide, currentSlug }: Props) {
  const currentIdx = guide.chapters.findIndex((c) => c.slug === currentSlug);

  const chapters = (
    <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
      {guide.chapters.map((ch, i) => {
        const current = i === currentIdx;
        return (
          <li key={ch.slug}>
            <a
              href={chapterHref(guide, ch.slug)}
              aria-current={current ? "page" : undefined}
              className={cn(readerLinkClass(current), "flex items-baseline gap-2.5 px-2")}
            >
              <span className={cn("shrink-0 font-mono text-meta tabular-nums", current ? "text-primary" : "text-faint")}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="text-balance">{ch.title}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );

  return (
    <aside className="guide-toc w-full max-w-[var(--measure)] self-start lg:max-w-none lg:sticky lg:top-[calc(var(--header-h)_+_1.5rem)] lg:pr-2">
      <details className="rounded-lg border border-border bg-card lg:hidden">
        <summary className="cursor-pointer px-4 py-3 font-mono text-meta-lg text-foreground">
          Chapters · {currentIdx + 1}/{guide.chapters.length}
        </summary>
        <div className="border-t border-border px-2 py-2">{chapters}</div>
      </details>
      <div className="hidden lg:block">
        <h2 className="m-0 mb-4 border-b border-border pb-2.5 font-mono text-meta-sm font-normal uppercase tracking-label text-faint">
          {guide.title}
        </h2>
        {chapters}
      </div>
    </aside>
  );
}
