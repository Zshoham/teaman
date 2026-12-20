import {
  BookOpenIcon,
  CalendarDaysIcon,
  FileTextIcon,
  LibraryBigIcon,
  PresentationIcon,
  ScaleIcon,
  type LucideIcon,
} from "lucide-react";
import { TYPE_LABEL, type Entry } from "@/lib/entries";
import { fmtDate } from "@/lib/format";

const TYPE_ICON: Record<Entry["type"], LucideIcon> = {
  note: FileTextIcon,
  reference: LibraryBigIcon,
  daily: CalendarDaysIcon,
  guide: BookOpenIcon,
  slides: PresentationIcon,
  decision: ScaleIcon,
};

interface Props {
  entry: Entry;
}

export function EntryCard({ entry: e }: Props) {
  const TypeIcon = TYPE_ICON[e.type];
  return (
    <article
      className="entry group py-7 [&:not([hidden])~&:not([hidden])]:border-t [&:not([hidden])~&:not([hidden])]:border-border"
      data-entry
      data-entry-id={e.id}
      data-type={e.type}
      data-tags={e.tags.join(" ")}
      data-updated={e.updated}
      data-created={e.created}
      data-title={e.title.toLowerCase()}
    >
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-meta-lg">
        <span className="tabular-nums text-faint">{fmtDate(e.updated)}</span>
        <span className="inline-flex items-center gap-1.5 text-primary">
          <TypeIcon size={14} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
          {TYPE_LABEL[e.type]}
        </span>
        <span className="tabular-nums whitespace-nowrap text-faint">{e.meta}</span>
      </div>
      <h2 className="entry-title relative m-0 font-serif text-2xl leading-tight font-normal tracking-tight text-balance text-foreground md:text-[28px]">
        {/* Prompt-style row marker, hung in the page gutter on hover/focus. */}
        <span
          className="absolute top-0 -left-5 hidden font-mono text-[0.45em] leading-[2.78] text-primary opacity-0 sm:block transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          aria-hidden="true"
        >
          ▶
        </span>
        <a href={e.href} className="entry-title-link text-inherit no-underline hover:text-primary">
          {e.title}
        </a>
      </h2>
      {e.excerpt && (
        <p className="mt-3 max-w-[700px] font-serif text-[15px] leading-relaxed text-muted-foreground text-pretty md:text-base">
          {e.excerpt}
        </p>
      )}
      {e.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {e.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              className="entry-tag"
              data-tag={tag}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}
