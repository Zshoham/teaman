import { cn } from '@/lib/utils';

export function readerLinkClass(current: boolean) {
  return cn(
    'min-w-0 rounded-md border-l-2 py-1.5 font-serif text-sm leading-snug no-underline transition-colors',
    current
      ? 'border-primary bg-muted text-foreground'
      : 'border-transparent text-muted-foreground hover:bg-muted hover:text-foreground',
  );
}
