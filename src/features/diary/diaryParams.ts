import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { isDateKey, toDateKey } from '@/domain/diary/dates';
import { suggestMeal } from '@/domain/diary/diary';
import { isMealType, type MealType } from '@/domain/diary/types';

export interface DiaryTarget {
  meal: MealType;
  date: string;
  /** El alimento elegido va a la receta que se está editando, no al diario. */
  pick?: 'recipe';
}

/** Destino leído de la ruta, con valores por defecto si faltan o son inválidos. Se propaga tal cual entre pantallas. */
export function useDiaryTarget(): DiaryTarget {
  const { meal, date, pick } = useLocalSearchParams<{ meal?: string; date?: string; pick?: string }>();
  return useMemo(() => {
    const now = new Date();
    return {
      meal: isMealType(meal) ? meal : suggestMeal(now.getHours()),
      date: isDateKey(date) ? date : toDateKey(now),
      ...(pick === 'recipe' ? { pick } : {}),
    };
  }, [meal, date, pick]);
}
