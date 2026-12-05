import { useEffect, useState } from 'react';
import { loadOpeningIndex, type OpeningIndex } from '../domain/openings';

export interface OpeningsState {
  index: OpeningIndex | null;
  loading: boolean;
  error: string | null;
}

export function useOpenings(): OpeningsState {
  const [index, setIndex] = useState<OpeningIndex | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadOpeningIndex()
      .then((idx) => {
        if (!active) return;
        setIndex(idx);
        setLoading(false);
      })
      .catch((e: unknown) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'Erreur de chargement des ouvertures');
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return { index, loading, error };
}
