import type { EntryType } from '@/lib/collections.mjs';
import { tagHref } from '@/lib/collection-url';

export function TagLink({ type, tag }: { type: EntryType; tag: string }) {
  return (
    <a className="entry-tag" href={tagHref(import.meta.env.BASE_URL, type, tag)}>
      #{tag}
    </a>
  );
}
