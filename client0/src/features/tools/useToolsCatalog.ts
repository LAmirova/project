import * as React from 'react';
import { listItems } from '@/api/items';
import { toToolsListing, type ToolsListing } from '@/lib/domain/tools';
import { TOOLS_SECTION_ID } from './config';

function normalizeItemsResponse(data: any): any[] {
  // бэкенд может вернуть { total, items } или просто массив
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

export function useToolsCatalog() {
  const [query, setQuery] = React.useState('');
  const [activeCategory, setActiveCategory] = React.useState('all');

  const [listings, setListings] = React.useState<ToolsListing[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // тупо: debounce на ввод, чтобы не долбить API
  const [debouncedQuery, setDebouncedQuery] = React.useState(query);
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  React.useEffect(() => {
    let cancelled = false;

    async function run() {
      setLoading(true);
      setError(null);
      try {
        const data = await listItems({
          section_id: TOOLS_SECTION_ID,
          q: debouncedQuery.trim() || undefined,
          sort: 'recent',
          limit: 50,
        });

        const items = normalizeItemsResponse(data);
        const mapped = items.map((it: any) => toToolsListing(it));

        if (!cancelled) setListings(mapped);
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message ? String(e.message) : 'Ошибка загрузки');
          setListings([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    run();
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  return {
    query,
    setQuery,
    activeCategory,
    setActiveCategory,
    listings,
    loading,
    error,
  };
}
