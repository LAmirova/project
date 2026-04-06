import * as React from 'react';
import type { Item } from '@/types';
import { getItem, uploadItem } from '@/api/items';
import { TOOLS_SECTION_ID } from './config';

export type ToolDraft = {
  id?: number;
  title: string;
  description: string;
  address: string;
  price_day: string;
  deposit: boolean;
};

export function useToolEditor(id?: number) {
  const [item, setItem] = React.useState<Item | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const it = await getItem(id);
      setItem(it);
    } catch (e: any) {
      setError(e?.message || 'Не удалось загрузить объявление');
    } finally {
      setLoading(false);
    }
  }, [id]);

  React.useEffect(() => {
    reload();
  }, [reload]);

  const save = React.useCallback(
    async (draft: ToolDraft, files?: { cardPhotos?: File[]; detailPhotos?: File[] }) => {
      try {
        setSaving(true);
        setSaveError(null);

        const payload: any = {
          id: draft.id,
          section_id: TOOLS_SECTION_ID,
          title: draft.title,
          description: draft.description,
          address: draft.address,
          price_day: draft.price_day ? Number(draft.price_day) : null,
          deposit: draft.deposit ? true : false,
        };

        const res = await uploadItem(payload, files);
        return res;
      } catch (e: any) {
        const msg = e?.message || 'Не удалось сохранить';
        setSaveError(msg);
        throw new Error(msg);
      } finally {
        setSaving(false);
      }
    },
    [],
  );

  return { item, loading, error, reload, save, saving, saveError };
}
