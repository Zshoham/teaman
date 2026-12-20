import { useEffect, useId, useRef, useState } from 'react';
import { ListFilterIcon } from 'lucide-react';

import type { FilterFieldConfig } from '@/components/reui/filters';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';

interface Props<T extends string> {
  field: FilterFieldConfig<T>;
  values: T[];
  onChange: (values: T[]) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Visible name of the compact trigger: "Filter by tag". */
export function filterByLabel(field: { label?: string }): string {
  return `Filter by ${(field.label ?? '').toLowerCase()}`;
}

/**
 * The compact resting state of a one-field filter bar: a single trigger that
 * opens the field's value picker directly, skipping an add-filter menu of one
 * item. It mirrors the ReUI value popover — a searchable combobox over
 * checkbox items — so the picker reads the same here and
 * on the full rule's chip. The bar swaps this for the full rule once a value
 * is picked and back again when the rule is cleared.
 */
export function FilterValuePicker<T extends string>({ field, values, onChange, open, onOpenChange }: Props<T>) {
  const [search, setSearch] = useState('');
  const [highlighted, setHighlighted] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const tabbingRef = useRef(false);
  const baseId = useId();

  useEffect(() => {
    if (open) inputRef.current?.focus();
    else setSearch('');
  }, [open]);

  useEffect(() => setHighlighted(-1), [search, open]);

  useEffect(() => {
    if (open && highlighted >= 0) {
      document.getElementById(`${baseId}-item-${highlighted}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [highlighted, open, baseId]);

  const options = field.options ?? [];
  const query = search.toLowerCase();
  // Keep rows in place while the picker is open. Moving checked items to
  // the top would leave the active descendant pointing at a different tag.
  const listed = options.filter(option => option.label.toLowerCase().includes(query));

  const toggle = (value: T) => {
    onChange(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  };

  const renderOption = (option: (typeof options)[number], index: number) => (
    <DropdownMenuCheckboxItem
      key={option.value}
      id={`${baseId}-item-${index}`}
      role="option"
      aria-selected={values.includes(option.value)}
      data-highlighted={highlighted === index || undefined}
      onMouseEnter={() => setHighlighted(index)}
      checked={values.includes(option.value)}
      className="data-highlighted:bg-accent data-highlighted:text-accent-foreground"
      // Multiselect: keep the menu open for further picks.
      closeOnClick={false}
      onCheckedChange={() => toggle(option.value)}
    >
      {option.icon}
      <span className="truncate">{option.label}</span>
    </DropdownMenuCheckboxItem>
  );

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="font-mono text-meta uppercase tracking-label-sm"
            data-filter-trigger
          >
            <ListFilterIcon aria-hidden="true" />
            {filterByLabel(field)}
          </Button>
        }
      />
      <DropdownMenuContent align="start" className="w-[220px] px-0">
        <Input
          ref={inputRef}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={true}
          aria-haspopup="listbox"
          aria-controls={`${baseId}-listbox`}
          aria-activedescendant={highlighted >= 0 ? `${baseId}-item-${highlighted}` : undefined}
          aria-label={`Search ${(field.label ?? '').toLowerCase()}`}
          placeholder={`Search ${(field.label ?? '').toLowerCase()}...`}
          className="h-8 rounded-none border-0 bg-transparent! px-2 text-sm shadow-none placeholder:text-foreground focus-visible:border-border focus-visible:ring-0 focus-visible:ring-offset-0"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onBlur={() => {
            // Keep typing focus while the pointer highlights an item, but let
            // Tab move on through the menu and out of it.
            if (open && !tabbingRef.current) inputRef.current?.focus();
            tabbingRef.current = false;
          }}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            tabbingRef.current = event.key === 'Tab';
            if (event.key === 'ArrowDown' && listed.length > 0) {
              event.preventDefault();
              setHighlighted((prev) => (prev < listed.length - 1 ? prev + 1 : 0));
            } else if (event.key === 'ArrowUp' && listed.length > 0) {
              event.preventDefault();
              setHighlighted((prev) => (prev > 0 ? prev - 1 : listed.length - 1));
            } else if (event.key === 'Enter' && highlighted >= 0) {
              event.preventDefault();
              const option = listed[highlighted];
              if (option) toggle(option.value);
            }
            // Escape and Tab reach the menu, which closes and restores focus.
            if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation();
          }}
        />
        <DropdownMenuSeparator />
        <div
          className="flex max-h-[min(var(--available-height),24rem)] w-full scroll-pt-2 scroll-pb-2 flex-col overscroll-contain"
          role="listbox"
          id={`${baseId}-listbox`}
          aria-multiselectable="true"
          aria-label={field.label}
        >
          {listed.length === 0 ? (
            <div className="py-2 text-center text-sm text-muted-foreground">No results found.</div>
          ) : (
            <ScrollArea className="size-full min-h-0 **:data-[slot=scroll-area-scrollbar]:m-0 [&_[data-slot=scroll-area-viewport]]:h-full [&_[data-slot=scroll-area-viewport]]:overscroll-contain">
              <DropdownMenuGroup className="px-1">
                {listed.map(renderOption)}
              </DropdownMenuGroup>
            </ScrollArea>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
