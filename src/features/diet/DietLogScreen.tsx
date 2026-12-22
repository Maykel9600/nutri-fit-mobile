import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { itemAmount, itemId, itemNutrients, withAmount } from '@/domain/diet/plan';
import { type PlanItem, type PlanMeal, SLOT_MEAL } from '@/domain/diet/types';
import { toDateKey } from '@/domain/diary/dates';
import { MAX_GRAMS, sumNutrients } from '@/domain/diary/diary';
import { MEALS, type MealType } from '@/domain/diary/types';
import { parseNumberInRange, RECIPE_LIMITS } from '@/domain/recipes/recipes';
import { backToDiary } from '@/features/diary/backToDiary';
import { useDiaryDay } from '@/features/diary/diaryQueries';
import { useI18n } from '@/i18n/useI18n';
import { Button } from '@/ui/components/Button';
import { FormField } from '@/ui/components/FormField';
import { NutrientTotals } from '@/ui/components/NutrientTotals';
import { Segmented } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { createStyles, spacing } from '@/ui/theme';

import { useDietState, useLogPlan } from './dietQueries';

/** Revisar cantidades y pasar al diario de hoy una comida (`?slot`) o el día entero. */
export function DietLogScreen() {
  const { t } = useI18n();
  const { slot } = useLocalSearchParams<{ slot?: string }>();
  const state = useDietState();

  if (state.isPending) return <StateView kind="loading" />;
  if (state.isError) return <StateView kind="error" message={t('diet.loadError')} onRetry={() => void state.refetch()} />;
  const meals = (state.data.plan?.meals ?? []).filter((m) => (!slot || m.slot === slot) && m.items.length > 0);
  if (meals.length === 0) return <StateView kind="empty" message={t('diet.gone')} />;
  return <LogForm meals={meals} single={!!slot} />;
}

/** Límite de una entrada del diario, en la unidad en la que se escribe. */
const maxAmount = (item: PlanItem) =>
  item.kind === 'recipe' ? RECIPE_LIMITS.portionsMax : (MAX_GRAMS * itemAmount(item).amount) / item.grams;

function LogForm({ meals, single }: { meals: readonly PlanMeal[]; single: boolean }) {
  const styles = useStyles();
  const { t, m, decimal, input, int, unit, foodName } = useI18n();
  const date = toDateKey(new Date());
  const today = useDiaryDay(date);
  const log = useLogPlan();
  const [target, setTarget] = useState<MealType>(SLOT_MEAL[meals[0].slot]);
  const [texts, setTexts] = useState<Record<string, string>>({});

  const rows = useMemo(
    () =>
      meals.map((meal) => ({
        meal,
        items: meal.items.map((original) => {
          const key = `${meal.slot}/${itemId(original)}`;
          const { amount, unit: u } = itemAmount(original);
          const text = texts[key] ?? input(amount);
          const parsed = parseNumberInRange(text, 0, Math.floor(maxAmount(original)), decimal);
          return { key, text, parsed, unit: u, item: parsed.ok ? withAmount(original, parsed.value) : original };
        }),
      })),
    [meals, texts, input, decimal],
  );

  const all = rows.flatMap((r) => r.items);
  const totals = sumNutrients(all.map((r) => itemNutrients(r.item)));
  const valid = all.every((r) => r.parsed.ok) && all.some((r) => r.parsed.ok && r.parsed.value > 0);
  const logged = sumNutrients(today.data ?? []).kcal;

  const onSave = () => {
    if (!valid || log.isPending) return;
    const groups = rows.map(({ meal, items }) => ({
      meal: single ? target : SLOT_MEAL[meal.slot],
      items: items.map((i) => i.item),
    }));
    log.mutate({ groups, date }, { onSuccess: backToDiary });
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.muted}>{t('diet.logHint')}</Text>
      <NutrientTotals title={t('diet.selected')} nutrients={totals} />
      {logged > 0 ? <Text style={styles.muted}>{t('diet.alreadyLogged', { kcal: int(logged) })}</Text> : null}

      {rows.map(({ meal, items }) => (
        <View key={meal.slot} style={styles.section}>
          <Text style={styles.title} accessibilityRole="header">
            {t(`diet.slot.${meal.slot}`)}
          </Text>
          {items.map((r) => {
            const name = r.item.kind === 'food' ? foodName(r.item.food) : r.item.recipe.name;
            return (
              <View key={r.key} style={styles.item}>
                <Text style={styles.name} numberOfLines={2}>
                  {name}
                </Text>
                <View style={styles.amount}>
                  <FormField
                    accessibilityLabel={t('recipe.amountOf', { name })}
                    value={r.text}
                    onChangeText={(v) => setTexts((prev) => ({ ...prev, [r.key]: v }))}
                    unit={unit(r.unit, r.parsed.ok ? r.parsed.value : 2)}
                    error={r.parsed.ok ? undefined : m(r.parsed.error)}
                    selectTextOnFocus
                  />
                </View>
              </View>
            );
          })}
        </View>
      ))}

      {single ? (
        <View style={styles.section}>
          <Text style={styles.title}>{t('diary.meal')}</Text>
          <Segmented
            options={MEALS.map((v) => ({ value: v, label: t(v === 'snack' ? 'meal.snackShort' : `meal.${v}`) }))}
            value={target}
            onChange={setTarget}
            accessibilityLabel={t('diary.meal')}
          />
        </View>
      ) : null}

      {log.isError ? <Text style={styles.error}>{t('diary.saveError')}</Text> : null}
      <Button
        label={single ? t('diary.addTo', { meal: t(`meal.${target}`).toLowerCase() }) : t('diet.logDay')}
        onPress={onSave}
        disabled={!valid}
        busy={log.isPending}
      />
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(5), paddingBottom: spacing(12) },
  section: { gap: spacing(3) },
  title: { color: colors.text, fontWeight: '700', fontSize: 16 },
  muted: { color: colors.muted, fontSize: 13 },
  error: { color: colors.danger },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing(3) },
  name: { flex: 1, color: colors.text },
  amount: { width: 150 },
}));
