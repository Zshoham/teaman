import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ListFilterIcon } from 'lucide-react';

import { FilterValuePicker } from '@/components/FilterValuePicker';
import {
  createFilter,
  Filters,
  type Filter,
  type FilterFieldConfig,
} from '@/components/reui/filters';
import { Button } from '@/components/ui/button';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { TooltipProvider } from '@/components/ui/tooltip';
import { coalesceFilterRules } from '@/lib/filter-rules';
import { cn } from '@/lib/utils';

interface Props<T extends string> {
  filters: Filter<T>[];
  fields: FilterFieldConfig<T>[];
  onChange: (filters: Filter<T>[]) => void;
  resultCount: number;
  totalCount: number;
  resultLabel: string;
  actions?: ReactNode;
  className?: string;
  /**
   * Whether a field can be added more than once. `false` also drops fields that
   * already have a chip from the add menu, which hides the trigger entirely
   * once every field is in use.
   */
  allowMultiple?: boolean;
}

/**
 * The field a bar with exactly one filterable field rests on: with nothing to
 * choose between, the bar shows a "Filter by <field>" trigger that opens its
 * value picker directly instead of a one-item add-filter menu.
 */
export function compactFilterField<T extends string>(
  fields: FilterFieldConfig<T>[],
): FilterFieldConfig<T> | null {
  if (fields.length !== 1) return null;
  const [field] = fields;
  return field.key && field.type === 'multiselect' ? field : null;
}

/** Shared ReUI filtering surface for collection pages such as Home and ADRs. */
export function CollectionFilterBar<T extends string>({
  filters,
  fields,
  onChange,
  resultCount,
  totalCount,
  resultLabel,
  actions,
  className,
  allowMultiple = true,
}: Props<T>) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const chipCount = useRef(filters.length);
  const compactField = compactFilterField(fields);
  const [pickerOpen, setPickerOpen] = useState(false);
  // At rest (no rule yet) the bar is the compact trigger alone. It stays
  // mounted while its picker is open, so picking several values in one go
  // keeps the menu anchored; the full rule shows beside it from the first pick.
  const showPicker = compactField !== null && (filters.length === 0 || pickerOpen);
  const pickerRule = compactField
    ? filters.find((filter) => filter.field === compactField.key)
    : undefined;
  // Emptying a chip from its own picker removes the chip, and the menu closes
  // with no trigger left to hand focus back to: give it to the bar instead.
  useEffect(() => {
    const removed = filters.length < chipCount.current;
    chipCount.current = filters.length;
    const toolbar = toolbarRef.current;
    if (!removed || !toolbar || document.activeElement !== document.body) return;
    toolbar.querySelector<HTMLElement>('[data-filter-trigger], button')?.focus({ preventScroll: true });
  }, [filters.length]);

  const handleChange = (next: Filter<T>[]) => {
    onChange(coalesceFilterRules(next));
  };

  const handlePick = (values: T[]) => {
    if (!compactField?.key) return;
    const key = compactField.key;
    const rest = filters.filter((filter) => filter !== pickerRule);
    if (values.length === 0) return handleChange(rest);
    const rule = pickerRule
      ? { ...pickerRule, values }
      : createFilter<T>(key, compactField.defaultOperator ?? 'is_any_of', values);
    handleChange([...rest, rule]);
  };

  const handlePickerOpenChange = (open: boolean) => {
    setPickerOpen(open);
    if (open || filters.length === 0) return;
    // Closing with a rule in place unmounts the compact trigger focus would
    // return to: hand it to the rule's value button instead, where the picker
    // reopens.
    requestAnimationFrame(() => {
      const chip = toolbarRef.current?.querySelector('[data-slot="button-group"]');
      const triggers = chip?.querySelectorAll<HTMLElement>('[data-slot="dropdown-menu-trigger"]');
      triggers?.item(triggers.length - 1)?.focus({ preventScroll: true });
    });
  };

  return (
    <TooltipProvider>
      <div
        ref={toolbarRef}
        className={cn(
          'sticky top-[var(--header-h)] z-20 flex flex-wrap items-center gap-3 border-b border-border bg-background py-3 max-[760px]:static max-[760px]:items-stretch',
          className,
        )}
        data-filter-toolbar
      >
        {/* A collection with nothing to filter on (a guides-only list, which
            carries no tags) keeps the count + sort row and drops the trigger
            rather than opening an empty menu. The scrollport clips what
            overflows it, so it is padded by the focus ring's reach — and,
            narrow, where the chips scroll in one row, below by the overlay
            scrollbar's height so the bar runs under the chips rather than
            over them — cancelled by matching negative margins. */}
        {fields.length > 0 && (
          <ScrollArea
            className="-m-1 min-w-0 max-w-[calc(100%+0.5rem)] max-[760px]:-mb-3.5 max-[760px]:w-[calc(100%+0.5rem)]"
            data-filter-scroll
          >
            <div className="flex items-center gap-1.5 p-1 max-[760px]:w-max max-[760px]:pb-3.5">
              {showPicker && compactField && (
                <FilterValuePicker
                  field={compactField}
                  values={pickerRule?.values ?? []}
                  onChange={handlePick}
                  open={pickerOpen}
                  onOpenChange={handlePickerOpenChange}
                />
              )}
              {(!compactField || filters.length > 0) && (
                <Filters
                  className="max-[760px]:flex-nowrap"
                  size="sm"
                  filters={filters}
                  fields={fields}
                  onChange={handleChange}
                  // A one-field bar holds one rule; its trigger is the compact one.
                  allowMultiple={compactField ? false : allowMultiple}
                  showSearchInput
                  trigger={
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="font-mono text-meta uppercase tracking-label-sm"
                      data-filter-trigger
                    >
                      <ListFilterIcon aria-hidden="true" />
                      Filter
                    </Button>
                  }
                />
              )}
            </div>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        )}

        <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
          <div
            className="flex items-center gap-1 font-mono text-meta-lg tabular-nums leading-snug text-muted-foreground"
            aria-live="polite"
          >
            <span>
              <b className="font-medium text-foreground">{resultCount}</b>{' '}
              of {totalCount} {resultLabel}
            </span>
          </div>
          {actions}
        </div>
      </div>
    </TooltipProvider>
  );
}
