import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { ADULT_AGE, dietTargets, resolveGoal } from '@/domain/diet/engine';
import { isOffTarget, planTotals } from '@/domain/diet/plan';
import type { DietPlan, DietPrefs } from '@/domain/diet/types';
import type { UserProfile } from '@/domain/nutrition/types';
import { DailyTotalsCard } from '@/features/diary/DailyTotalsCard';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { useRecipes } from '@/features/recipes/recipeQueries';
import { useI18n } from '@/i18n/useI18n';
import { Button } from '@/ui/components/Button';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing } from '@/ui/theme';

import { DietNotice } from './DietNotice';
import { DietPreferences } from './DietPreferences';
import { togglePin, useDietState, usePinnedRecipes, usePinRecipe, usePropose, useUpdatePlan } from './dietQueries';
import { PlanMealCard } from './PlanMealCard';

export function DietPlanScreen() {
  const styles = useStyles();
  const { t } = useI18n();
  const profile = useProfileStore((s) => s.profile);
  const state = useDietState();

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.centerText}>{t('diet.needProfile')}</Text>
        <Button label={t('diet.goProfile')} onPress={() => router.dismissTo('/profile')} />
      </View>
    );
  }
  if (state.isPending) return <StateView kind="loading" />;
  if (state.isError) return <StateView kind="error" message={t('diet.loadError')} onRetry={() => void state.refetch()} />;
  return <PlanView profile={profile} prefs={state.data.prefs} plan={state.data.plan} />;
}

function PlanView({ profile, prefs, plan }: { profile: UserProfile; prefs: DietPrefs; plan: DietPlan | null }) {
  const styles = useStyles();
  const { t } = useI18n();
  const recipes = useRecipes();
  const pinnedRecipes = usePinnedRecipes();
  const pinRecipe = usePinRecipe();
  const propose = usePropose();
  const update = useUpdatePlan();
  // Lo que se acaba de elegir se ve al momento, antes de que termine de guardarse.
  const [draft, setDraft] = useState<DietPrefs | null>(null);
  const [pinnedDraft, setPinnedDraft] = useState<readonly string[] | null>(null);
  const current = draft ?? prefs;
  const pinned = pinnedDraft ?? pinnedRecipes.data ?? [];

  const goal = resolveGoal(profile, current);
  const targets = dietTargets(profile, current);
  const busy = propose.isPending || update.isPending || pinRecipe.isPending;

  const recalculate = (next: DietPrefs) =>
    propose.mutate({ profile, prefs: next, previous: plan }, { onSettled: () => setDraft(null) });

  const onChange = (patch: Partial<DietPrefs>) => {
    const next = { ...current, ...patch };
    setDraft(next);
    if (plan) recalculate(next);
  };

  const onTogglePreset = (id: string, on: boolean) => {
    setPinnedDraft(on ? [...pinned, id] : pinned.filter((p) => p !== id));
    pinRecipe.mutate(
      { id, pinned: on },
      {
        onSuccess: () => plan && recalculate(current),
        onSettled: () => void pinnedRecipes.refetch().then(() => setPinnedDraft(null)),
      },
    );
  };

  const { released = [], skipped = [] } = propose.data ?? {};
  const totals = plan && planTotals(plan);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <DietNotice filters={current.exclusions.length > 0} />
      {totals ? <DailyTotalsCard totals={totals} targets={targets} /> : <Text style={styles.intro}>{t('diet.intro')}</Text>}

      <DietPreferences
        // Al crear la primera propuesta se pliegan para dejarla a la vista.
        key={plan ? 'plan' : 'new'}
        prefs={current}
        goal={goal}
        profileGoal={profile.goal}
        minor={profile.age < ADULT_AGE}
        recipes={recipes.data ?? []}
        pinned={pinned}
        initiallyOpen={!plan}
        onChange={onChange}
        onTogglePreset={onTogglePreset}
      />

      {propose.isError || update.isError || pinRecipe.isError ? <Text style={styles.error}>{t('diet.saveError')}</Text> : null}
      {released.length > 0 ? (
        <Text style={styles.warning}>
          {t('diet.released', { meals: released.map((s) => t(`diet.slot.${s}`).toLowerCase()).join(', ') })}
        </Text>
      ) : null}
      {skipped.length > 0 ? (
        <Text style={styles.warning}>{t('diet.skipped', { names: skipped.map((r) => `«${r.name}»`).join(', ') })}</Text>
      ) : null}
      {totals && !busy && isOffTarget(totals, targets) ? <Text style={styles.warning}>{t('diet.offTarget')}</Text> : null}

      {plan ? (
        <>
          <Button
            variant="secondary"
            icon="refresh"
            label={t('diet.another')}
            onPress={() => recalculate({ ...current, variant: current.variant + 1 })}
            busy={propose.isPending}
            disabled={plan.meals.every((m) => m.pinned)}
          />
          {plan.meals.map((m) => (
            <PlanMealCard key={m.slot} meal={m} goal={goal} busy={busy} onTogglePin={() => update.mutate(togglePin(m.slot))} />
          ))}
          <Button icon="journal-outline" label={t('diet.logDay')} onPress={() => router.push('/diet-log')} />
          <Button variant="secondary" icon="cart-outline" label={t('nav.shopping')} onPress={() => router.push('/shopping')} />
        </>
      ) : (
        <Button icon="restaurant-outline" label={t('diet.create')} onPress={() => recalculate(current)} busy={busy} />
      )}
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(12) },
  center: { flex: 1, justifyContent: 'center', gap: spacing(5), padding: spacing(6), backgroundColor: colors.bg },
  centerText: { color: colors.muted, textAlign: 'center', fontSize: 16 },
  intro: { color: colors.text, fontSize: 16, lineHeight: 23 },
  error: { color: colors.danger },
  warning: { color: colors.warning, backgroundColor: colors.warningSoft, borderRadius: radius, padding: spacing(3) },
}));
