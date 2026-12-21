import { msg, type Msg } from '../message';
import type { NutritionPlan, UserProfile } from '../nutrition/types';

export type SupplementId = 'hydration' | 'protein' | 'creatine' | 'caffeine';

export interface SupplementRecommendation {
  id: SupplementId;
  name: Msg;
  dose: Msg;
  timing: Msg;
  rationale: Msg;
  evidence: 'high' | 'moderate';
  cautions: Msg[];
}

export interface SupplementGuide {
  disclaimer: Msg;
  notice?: Msg;
  items: SupplementRecommendation[];
}

export const MAX_CAFFEINE_MG_DAY = 400;

/** Dosis orientativas según peso y objetivo. Los textos (y el aviso médico) están en los diccionarios. */
export function getSupplementGuide(profile: UserProfile, plan: NutritionPlan): SupplementGuide {
  const w = profile.weightKg;
  const disclaimer = msg('supp.disclaimer');

  const hydration: SupplementRecommendation = {
    id: 'hydration',
    name: msg('supp.hydration.name'),
    dose: msg('supp.hydration.dose', { liters: Math.round(w * 0.35) / 10 }),
    timing: msg('supp.hydration.timing'),
    rationale: msg('supp.hydration.rationale'),
    evidence: 'moderate',
    cautions: [msg('supp.hydration.caution')],
  };

  if (profile.age < 18) return { disclaimer, notice: msg('supp.minorNotice'), items: [hydration] };

  const low = Math.min(Math.round(w * 3), MAX_CAFFEINE_MG_DAY);
  const high = Math.min(Math.round(w * 6), MAX_CAFFEINE_MG_DAY);

  return {
    disclaimer,
    items: [
      {
        id: 'protein',
        name: msg('supp.protein.name'),
        dose: msg('supp.protein.dose', { grams: plan.targets.proteinG }),
        timing: msg('supp.protein.timing', { perMeal: Math.round(plan.targets.proteinG / 4) }),
        rationale: msg('supp.protein.rationale'),
        evidence: 'high',
        cautions: [msg('supp.protein.caution1'), msg('supp.protein.caution2')],
      },
      {
        id: 'creatine',
        name: msg('supp.creatine.name'),
        dose: msg(w >= 90 ? 'supp.creatine.doseHeavy' : 'supp.creatine.dose'),
        timing: msg('supp.creatine.timing', { load: Math.round(w * 0.3) }),
        rationale: msg('supp.creatine.rationale'),
        evidence: 'high',
        cautions: [msg('supp.creatine.caution1'), msg('supp.creatine.caution2')],
      },
      {
        id: 'caffeine',
        name: msg('supp.caffeine.name'),
        dose: low === high ? msg('supp.caffeine.doseMax', { mg: low }) : msg('supp.caffeine.dose', { low, high }),
        timing: msg('supp.caffeine.timing'),
        rationale: msg('supp.caffeine.rationale', { max: MAX_CAFFEINE_MG_DAY }),
        evidence: 'high',
        cautions: [msg('supp.caffeine.caution')],
      },
      hydration,
    ],
  };
}
