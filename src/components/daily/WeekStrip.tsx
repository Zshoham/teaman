import { useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import {
  addDays, dateFromIsoDate, dayAnchor, localIsoDate, SHORT_FROM_INDEX,
  WEEKDAY_LONG, weekHref, type DailyWeekShape,
} from "@/lib/dailies-shared";
import { fmtDate, fmtDayRange, fmtWeeksAgo } from "@/lib/format";
import { stripLeadingFade, stripRestingLeft } from "@/lib/week-strip";
import { DatePicker } from "./DatePicker";

interface Props {
  weeks: DailyWeekShape[];
  currentId: string;
  dates: string[];
}

export function WeekStrip({ weeks, currentId, dates }: Props) {
  const currentIdx = weeks.findIndex((w) => w.id === currentId);
  const prev = currentIdx >= 0 && currentIdx < weeks.length - 1 ? weeks[currentIdx + 1] : null;
  const next = currentIdx > 0 ? weeks[currentIdx - 1] : null;

  // `weeks` is newest-first (consumed that way elsewhere). The strip renders
  // oldest → newest left-to-right so the chevron directions match the visual
  // motion: left = older = leftward; right = newer = rightward.
  const chipWeeks = weeks.slice().reverse();

  const stripRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    const strip = stripRef.current;
    const active = activeRef.current;
    if (!strip || !active) return;
    // `relative` on the strip makes the chip offsets its own.
    const chips = Array.from(strip.children as HTMLCollectionOf<HTMLElement>);
    const left = stripRestingLeft({
      chipLefts: chips.map((chip) => chip.offsetLeft),
      active: { left: active.offsetLeft, width: active.offsetWidth },
      clientWidth: strip.clientWidth,
      pad: Number.parseFloat(getComputedStyle(strip).scrollPaddingLeft) || 0,
    });
    strip.scrollTo({ left, behavior: "instant" as ScrollBehavior });
  }, []);

  // The strip scrolls sideways with no scrollbar: an edge fades out only
  // while there are more weeks past it, and a plain mouse wheel scrolls the
  // strip (a trackpad's own horizontal swipe is left alone).
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;

    const syncEdges = () => {
      const max = strip.scrollWidth - strip.clientWidth;
      strip.dataset.moreBefore = String(strip.scrollLeft > 1);
      strip.dataset.moreAfter = String(strip.scrollLeft < max - 1);
      const fade = Number.parseFloat(getComputedStyle(strip).scrollPaddingLeft) || 0;
      const first = Array.from(strip.children as HTMLCollectionOf<HTMLElement>)
        .find((chip) => chip.offsetLeft >= strip.scrollLeft - 1);
      const edge = first ? first.offsetLeft - strip.scrollLeft : fade;
      strip.style.setProperty("--strip-fade-start", `${stripLeadingFade(fade, edge)}px`);
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const delta = e.deltaMode === WheelEvent.DOM_DELTA_LINE ? e.deltaY * 16 : e.deltaY;
      const max = strip.scrollWidth - strip.clientWidth;
      // At the end the strip is heading toward, let the page scroll instead.
      if ((delta < 0 && strip.scrollLeft <= 0) || (delta > 0 && strip.scrollLeft >= max - 1)) return;
      e.preventDefault();
      strip.scrollBy({ left: delta, behavior: "instant" as ScrollBehavior });
    };

    syncEdges();
    const resize = new ResizeObserver(syncEdges);
    resize.observe(strip);
    strip.addEventListener("scroll", syncEdges, { passive: true });
    strip.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      resize.disconnect();
      strip.removeEventListener("scroll", syncEdges);
      strip.removeEventListener("wheel", onWheel);
    };
  }, []);

  const navCls =
    "inline-flex h-auto min-w-[38px] items-center justify-center rounded-md border border-border bg-transparent px-3 text-foreground no-underline transition-colors hover:border-foreground hover:bg-muted md:px-3.5";

  return (
    <nav className="sticky top-[var(--header-h)] z-[8] border-b border-border bg-background py-3" aria-label="Week navigation" data-week-strip>
      <div className="flex items-stretch gap-2.5">
        {prev ? (
          <a
            className={navCls}
            href={weekHref(prev)}
            title={`previous week — ${fmtDayRange(prev.start, prev.end)}`}
            aria-label="Previous week"
          >
            <ChevronLeftIcon className="size-3.5" aria-hidden="true" />
          </a>
        ) : (
          <span className={cn(navCls, "pointer-events-none cursor-default text-faint")} aria-hidden="true">
            <ChevronLeftIcon className="size-3.5" aria-hidden="true" />
          </span>
        )}

        <div
          ref={stripRef}
          data-strip-chips
          className="week-strip-chips relative flex min-w-0 flex-1 snap-x items-stretch gap-2 overflow-x-auto scroll-smooth"
        >
          {chipWeeks.map((w) => {
            const active = w.id === currentId;
            const range = fmtDayRange(w.start, w.end);
            return (
              <a
                key={w.id}
                ref={active ? activeRef : undefined}
                className={cn(
                  "flex shrink-0 snap-start items-baseline gap-2 rounded-md border bg-transparent px-3.5 py-2 whitespace-nowrap text-foreground no-underline transition-colors",
                  active ? "border-primary" : "border-border hover:border-foreground hover:bg-muted",
                )}
                href={weekHref(w)}
                data-week={w.id}
                data-current={active ? "true" : "false"}
                aria-current={active ? "page" : undefined}
              >
                <span className="tabular-nums font-mono text-meta-lg text-inherit">{range}</span>
                <span className="tabular-nums font-mono text-meta-sm text-faint">{fmtWeeksAgo(w.start)}</span>
              </a>
            );
          })}
        </div>

        {next ? (
          <a
            className={navCls}
            href={weekHref(next)}
            title={`next week — ${fmtDayRange(next.start, next.end)}`}
            aria-label="Next week"
          >
            <ChevronRightIcon className="size-3.5" aria-hidden="true" />
          </a>
        ) : (
          <span className={cn(navCls, "pointer-events-none cursor-default text-faint")} aria-hidden="true">
            <ChevronRightIcon className="size-3.5" aria-hidden="true" />
          </span>
        )}

        <DatePicker weeks={weeks} currentId={currentId} triggerClassName={navCls} />
      </div>
      <DayStrip currentId={currentId} dates={dates} />
    </nav>
  );
}

function DayStrip({ currentId, dates }: Pick<Props, "currentId" | "dates">) {
  const start = dateFromIsoDate(currentId);
  const [reading, setReading] = useState(dates[0]);
  const row = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = row.current;
    if (!strip) return;
    const sections = Array.from(document.querySelectorAll<HTMLElement>("section[data-day]"));
    // Several day anchors can share the same scroll position near the end
    // of a week. Honor the explicit destination until the reader moves on.
    let destination: HTMLElement | undefined;
    const sync = () => {
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      if (destination) {
        const margin = parseFloat(getComputedStyle(destination).scrollMarginTop);
        const target = window.scrollY + destination.getBoundingClientRect().top - margin;
        if (Math.abs(window.scrollY - Math.min(maxScroll, Math.max(0, target))) <= 1) {
          setReading(destination.dataset.day!);
          return;
        }
        destination = undefined;
      }
      const top = strip.getBoundingClientRect().bottom;
      const line = top + Math.min(120, (window.innerHeight - top) / 3);
      const atEnd = window.scrollY > 0 && window.scrollY >= maxScroll - 1;
      const section = atEnd ? sections.at(-1) : sections.findLast(el => el.getBoundingClientRect().top <= line);
      setReading(section?.dataset.day ?? dates[0]);
    };
    const followHash = () => {
      destination = sections.find(section => section.id === location.hash.slice(1));
      sync();
    };
    // Navigating to the same hash again scrolls without a hashchange.
    const repeatJump = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (link?.hash === location.hash) requestAnimationFrame(followHash);
    };
    followHash();
    strip.addEventListener("click", repeatJump);
    window.addEventListener("hashchange", followHash);
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    return () => {
      strip.removeEventListener("click", repeatJump);
      window.removeEventListener("hashchange", followHash);
      window.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [dates]);

  return (
    <div ref={row} className="mx-auto mt-2 grid max-w-xs grid-cols-7 text-center font-mono text-meta" role="group" aria-label="Days this week">
      {SHORT_FROM_INDEX.map((weekday, index) => {
        const day = addDays(start, index);
        const date = localIsoDate(day);
        const label = `${WEEKDAY_LONG[weekday]}, ${fmtDate(day)}`;
        if (!dates.includes(date)) {
          return <span key={date} className="pt-1 text-faint" title={`${label} — no entry`}>{weekday}</span>;
        }
        const active = date === reading;
        return (
          <a
            key={date}
            href={`#${dayAnchor(date)}`}
            aria-label={label}
            title={label}
            aria-current={active ? "location" : undefined}
            className={cn(
              "flex flex-col items-center gap-1 rounded-md py-1 no-underline hover:bg-muted",
              active ? "font-semibold text-primary" : "text-foreground",
            )}
          >
            {weekday}
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", active ? "scale-125 bg-primary" : "bg-muted-foreground")} />
          </a>
        );
      })}
    </div>
  );
}
