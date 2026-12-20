import { describe, expect, it } from 'vitest';

import { compactFilterField } from '@/components/CollectionFilterBar';
import { filterByLabel } from '@/components/FilterValuePicker';
import { multiselectField, tagField } from '@/components/filter-fields';

const tags = tagField([{ tag: 'astro', count: 2 }]);
const types = multiselectField({ key: 'type', label: 'Type', icon: null, options: [] });

describe('compactFilterField', () => {
  it('rests a single-field bar on its one field', () => {
    expect(compactFilterField([tags])).toBe(tags);
  });

  it('keeps the add-filter menu when there are fields to choose between', () => {
    expect(compactFilterField([types, tags])).toBeNull();
    expect(compactFilterField([])).toBeNull();
  });

  it('only compacts fields with a value picker', () => {
    expect(compactFilterField([{ key: 'q', label: 'Text', type: 'text' }])).toBeNull();
  });
});

describe('filterByLabel', () => {
  it('names the trigger after the field', () => {
    expect(filterByLabel(tags)).toBe('Filter by tag');
  });
});
