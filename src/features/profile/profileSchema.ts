import { z } from 'zod';

import type { UserProfile } from '@/domain/nutrition/types';

/** Campos numéricos como string (vienen de TextInput); acepta coma decimal. El primer error de cada campo gana. */
const numberField = (label: string, min: number, max: number, integer = false) =>
  z
    .string()
    .trim()
    .min(1, `${label}: campo obligatorio`)
    .transform((v) => Number(v.replace(',', '.')))
    .refine((n) => Number.isFinite(n), `${label}: introduce un número`)
    .refine((n) => !integer || Number.isInteger(n), `${label}: debe ser un número entero`)
    .refine((n) => n >= min && n <= max, `${label}: debe estar entre ${min} y ${max}`);

export const profileFormSchema = z.object({
  sex: z.enum(['male', 'female']),
  age: numberField('Edad', 14, 100, true),
  heightCm: numberField('Altura', 120, 230),
  weightKg: numberField('Peso', 35, 300),
  activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active']),
  goal: z.enum(['cut', 'maintain', 'bulk']),
});

export type ProfileFormValues = z.input<typeof profileFormSchema>;
export type FormErrors = Partial<Record<keyof ProfileFormValues, string>>;

export const EMPTY_FORM: ProfileFormValues = {
  sex: 'male',
  age: '',
  heightCm: '',
  weightKg: '',
  activityLevel: 'moderate',
  goal: 'maintain',
};

export type ValidationResult = { ok: true; data: UserProfile } | { ok: false; errors: FormErrors };

export function validateProfileForm(values: ProfileFormValues): ValidationResult {
  const result = profileFormSchema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };

  const errors: FormErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof ProfileFormValues | undefined;
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

export const profileToFormValues = (p: UserProfile): ProfileFormValues => ({
  sex: p.sex,
  age: String(p.age),
  heightCm: String(p.heightCm).replace('.', ','),
  weightKg: String(p.weightKg).replace('.', ','),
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
