import { z } from 'zod';

import { msg, type Msg } from '@/domain/message';
import { type DecimalSeparator, parseDecimal } from '@/domain/numbers';
import type { UserProfile } from '@/domain/nutrition/types';

const RANGES = {
  age: { min: 14, max: 100, integer: true },
  heightCm: { min: 120, max: 230, integer: false },
  weightKg: { min: 35, max: 300, integer: false },
} as const;
type NumericField = keyof typeof RANGES;

export interface ProfileFormValues extends Pick<UserProfile, 'sex' | 'activityLevel' | 'goal'> {
  /** Los números son texto mientras se editan. */
  age: string;
  heightCm: string;
  weightKg: string;
}

const profileSchema = z.object({
  sex: z.enum(['male', 'female']),
  age: z.number(),
  heightCm: z.number(),
  weightKg: z.number(),
  activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active']),
  goal: z.enum(['cut', 'maintain', 'bulk']),
});

export type FormErrors = Partial<Record<keyof ProfileFormValues, Msg>>;

export const EMPTY_FORM: ProfileFormValues = {
  sex: 'male',
  age: '',
  heightCm: '',
  weightKg: '',
  activityLevel: 'moderate',
  goal: 'maintain',
};

export type ValidationResult = { ok: true; data: UserProfile } | { ok: false; errors: FormErrors };

export function validateProfileForm(values: ProfileFormValues, decimal: DecimalSeparator = ','): ValidationResult {
  const errors: FormErrors = {};
  const numbers = {} as Record<NumericField, number>;

  for (const field of Object.keys(RANGES) as NumericField[]) {
    const { min, max, integer } = RANGES[field];
    const n = parseDecimal(values[field], decimal);
    if (!values[field].trim()) errors[field] = msg('error.required');
    else if (n === null) errors[field] = msg('error.number');
    else if (integer && !Number.isInteger(n)) errors[field] = msg('error.integer');
    else if (n < min || n > max) errors[field] = msg('error.range', { min, max });
    else numbers[field] = n;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const result = profileSchema.safeParse({ ...values, ...numbers });
  return result.success ? { ok: true, data: result.data } : { ok: false, errors };
}

export const profileToFormValues = (p: UserProfile, fmt: (n: number) => string): ProfileFormValues => ({
  sex: p.sex,
  age: fmt(p.age),
  heightCm: fmt(p.heightCm),
  weightKg: fmt(p.weightKg),
  activityLevel: p.activityLevel,
  goal: p.goal,
});

export const sameProfile = (a: UserProfile | null, b: UserProfile | null): boolean =>
  !!a &&
  !!b &&
  a.sex === b.sex &&
  a.age === b.age &&
  a.heightCm === b.heightCm &&
  a.weightKg === b.weightKg &&
  a.activityLevel === b.activityLevel &&
  a.goal === b.goal;

/**
 * El formulario no edita el gasto medido ni el peso objetivo. El gasto deja de valer si cambia algo de
 * lo que depende (actividad, sexo, edad o altura); un cambio de peso ya lo recoge la siguiente revisión.
 */
export function keepMeasured(next: UserProfile, current: UserProfile | null): UserProfile {
  if (!current) return next;
  const valid =
    next.activityLevel === current.activityLevel &&
    next.sex === current.sex &&
    next.age === current.age &&
    next.heightCm === current.heightCm;
  return {
    ...next,
    goalWeightKg: next.heightCm === current.heightCm ? current.goalWeightKg : undefined,
    measuredTdee: valid ? current.measuredTdee : undefined,
  };
}
