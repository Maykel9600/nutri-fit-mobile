import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';

import { isDateKey, toDateKey } from '@/domain/diary/dates';
import { suggestMeal } from '@/domain/diary/diary';
import { isMealType, type MealType } from '@/domain/diary/types';

export interface DiaryTarget {
  meal: MealType;
  date: string;
}

/** Comida y día destino leídos de la ruta, con valores por defecto si faltan o son inválidos. */
export function useDiaryTarget(): DiaryTarget {
  const { meal, date } = useLocalSearchParams<{ meal?: string; date?: string }>();
  return useMemo(() => {
    const now = new Date();
    return {
      meal: isMealType(meal) ? meal : suggestMeal(now.getHours()),
      date: isDateKey(date) ? date : toDateKey(now),
    };
  }, [meal, date]);
}
