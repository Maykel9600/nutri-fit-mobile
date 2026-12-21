import type { NutritionPlan, UserProfile } from '../nutrition/types';

export const SUPPLEMENT_DISCLAIMER =
  'Información educativa y orientativa, no es consejo médico. Consulta con un médico, dietista-nutricionista ' +
  'o farmacéutico antes de tomar suplementos, sobre todo si tienes alguna patología, tomas medicación, ' +
  'estás embarazada o en periodo de lactancia.';

export interface SupplementRecommendation {
  id: 'hydration' | 'protein' | 'creatine' | 'caffeine';
  name: string;
  dose: string;
  timing: string;
  rationale: string;
  evidence: 'alta' | 'moderada';
  cautions: string[];
}

export interface SupplementGuide {
  disclaimer: string;
  notice?: string;
  items: SupplementRecommendation[];
}

const MAX_CAFFEINE_MG_DAY = 400;
const formatLiters = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');

export function getSupplementGuide(profile: UserProfile, plan: NutritionPlan): SupplementGuide {
  const w = profile.weightKg;

  const hydration: SupplementRecommendation = {
    id: 'hydration',
    name: 'Hidratación',
    dose: `≈ ${formatLiters(w * 0.035)} L/día (≈35 ml/kg) + 0,5–0,75 L por hora de entreno`,
    timing: 'Repartida durante el día; bebe antes, durante y después de entrenar.',
    rationale: 'Estimación general: varía con el clima, la sudoración y la cantidad de agua de los alimentos.',
    evidence: 'moderada',
    cautions: ['Con patología renal o cardíaca, sigue la pauta de tu médico.'],
  };

  if (profile.age < 18) {
    return {
      disclaimer: SUPPLEMENT_DISCLAIMER,
      notice:
        'En menores de 18 años solo mostramos pautas de hidratación. Los suplementos deben valorarse con un profesional.',
      items: [hydration],
    };
  }

  const perMeal = Math.round(plan.targets.proteinG / 4);
  const caffeineLow = Math.min(Math.round(w * 3), MAX_CAFFEINE_MG_DAY);
  const caffeineHigh = Math.min(Math.round(w * 6), MAX_CAFFEINE_MG_DAY);

  return {
    disclaimer: SUPPLEMENT_DISCLAIMER,
    items: [
      {
        id: 'protein',
        name: 'Proteína (dieta y, si hace falta, suplemento)',
        dose: `${plan.targets.proteinG} g/día en total`,
        timing: `Repartida en 3–5 tomas; por ejemplo, 4 comidas de ≈${perMeal} g.`,
        rationale:
          'La proteína en polvo es solo una forma cómoda de llegar al objetivo cuando no lo alcanzas con comida.',
        evidence: 'alta',
        cautions: [
          'Revisa alérgenos (leche, soja, gluten).',
          'Con enfermedad renal, consulta antes de aumentar la proteína.',
        ],
      },
      {
        id: 'creatine',
        name: 'Creatina monohidrato',
        dose: w >= 90 ? '5 g/día' : '3–5 g/día',
        timing:
          'A cualquier hora: lo importante es la constancia diaria. Carga opcional: ' +
          `${Math.round(w * 0.3)} g/día en 4 tomas durante 5–7 días.`,
        rationale: 'Es el suplemento con más evidencia para fuerza y rendimiento en esfuerzos cortos e intensos.',
        evidence: 'alta',
        cautions: [
          'Puede subir 1–2 kg de peso por retención de agua intramuscular.',
          'Con patología renal, consulta antes de tomarla.',
        ],
      },
      {
        id: 'caffeine',
        name: 'Cafeína (opcional, preentreno)',
        dose:
          caffeineLow === caffeineHigh
            ? `${caffeineLow} mg`
            : `${caffeineLow}–${caffeineHigh} mg (empieza por la dosis baja)`,
        timing: '30–60 min antes de entrenar; evítala en las 6 h previas a dormir.',
        rationale: `Mejora el rendimiento y la percepción del esfuerzo. No superes ${MAX_CAFFEINE_MG_DAY} mg/día en total, incluido el café.`,
        evidence: 'alta',
        cautions: ['Evítala con hipertensión no controlada, arritmias, ansiedad, embarazo o lactancia.'],
      },
      hydration,
    ],
  };
}
