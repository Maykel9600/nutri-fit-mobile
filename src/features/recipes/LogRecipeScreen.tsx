import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { toDateKey } from '@/domain/diary/dates';
import { MEALS, type MealEntry, type MealType } from '@/domain/diary/types';
import {
  buildRecipeEntry,
  buildSnapshot,
  MAX_INGREDIENT_AMOUNT,
  parseNumberInRange,
  QUICK_SCALES,
  type Recipe,
  RECIPE_LIMITS,
  type RecipeSnapshot,
  scaleSnapshot,
  snapshotTotals,
} from '@/domain/recipes/recipes';
import { backToDiary } from '@/features/diary/backToDiary';
import { useDiaryTarget } from '@/features/diary/diaryParams';
import { useDeleteMealEntry, useMealEntry, useSaveMealEntry } from '@/features/diary/diaryQueries';
import { useI18n } from '@/i18n/useI18n';
import { createId } from '@/lib/id';
import { Button } from '@/ui/components/Button';
import { Chip } from '@/ui/components/Chip';
import { FormField } from '@/ui/components/FormField';
import { NutrientTotals } from '@/ui/components/NutrientTotals';
import { Segmented } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { createStyles, spacing } from '@/ui/theme';

import { useRecipe } from './recipeQueries';
import { useRecipeDraft } from './useRecipeDraft';

/** Registrar una receta (`?recipeId&meal&date`) o editar un registro (`?entryId`), que usa su propia copia. */
export function LogRecipeScreen() {
  const { t } = useI18n();
  const { recipeId, entryId } = useLocalSearchParams<{ recipeId?: string; entryId?: string }>();
  const target = useDiaryTarget();
  const entry = useMealEntry(entryId);
  const recipe = useRecipe(entryId ? undefined : recipeId);

  if (entry.isLoading || recipe.isLoading) return <StateView kind="loading" />;
  if (entry.isError || recipe.isError) {
    return (
      <StateView
        kind="error"
        message={t('recipe.loadError')}
        onRetry={() => void (entryId ? entry.refetch() : recipe.refetch())}
      />
    );
  }
  if (entry.data?.snapshot) {
    const { snapshot, meal, date } = entry.data;
    return <LogForm original={snapshot} entry={entry.data} recipeId={entry.data.recipeId} meal={meal} date={date} />;
  }
  if (recipe.data) {
    return (
      <LogForm
        // Al volver de editar la receta se parte de su nueva versión.
        key={recipe.data.updatedAt}
        original={buildSnapshot(recipe.data, 1)}
        recipe={recipe.data}
        recipeId={recipe.data.id}
        meal={target.meal}
        date={target.date}
      />
    );
  }
  return <StateView kind="empty" message={t(entryId ? 'diary.entryGone' : 'recipe.gone')} />;
}

interface FormProps {
  /** Copia de partida: nunca se modifica, todo lo demás se calcula sobre ella. */
  original: RecipeSnapshot;
  recipe?: Recipe;
  recipeId?: string;
  entry?: MealEntry;
  meal: MealType;
  date: string;
}

function LogForm({ original, recipe, recipeId, entry, meal: initialMeal, date }: FormProps) {
  const styles = useStyles();
  const { t, m, decimal, input, num, day, unit, foodName } = useI18n();
  const save = useSaveMealEntry();
  const remove = useDeleteMealEntry();
  const editRecipe = useRecipeDraft((s) => s.edit);

  const [meal, setMeal] = useState(initialMeal);
  const [portionsText, setPortionsText] = useState(() => input(original.portions));
  const [portions, setPortions] = useState(original.portions);
  const [factors, setFactors] = useState<Record<number, number>>({});
  /** Textos en edición de los ingredientes; al cambiar las raciones se vuelven a calcular. */
  const [texts, setTexts] = useState<Record<number, string>>({});

  const parsePortions = (text: string) =>
    parseNumberInRange(text, RECIPE_LIMITS.portionsMin, RECIPE_LIMITS.portionsMax, decimal);
  const parseIngredient = (text: string) => parseNumberInRange(text, 0, MAX_INGREDIENT_AMOUNT, decimal);

  const onPortions = (text: string) => {
    setPortionsText(text);
    const parsed = parsePortions(text);
    if (parsed.ok) {
      setPortions(parsed.value);
      setTexts({});
    }
  };

  const onIngredient = (index: number, text: string) => {
    setTexts((prev) => ({ ...prev, [index]: text }));
    const parsed = parseIngredient(text);
    const base = (original.ingredients[index].amount * portions) / original.portions;
    if (parsed.ok && base > 0) setFactors((prev) => ({ ...prev, [index]: parsed.value / base }));
  };

  const snapshot = scaleSnapshot(original, portions, factors);
  const parsedPortions = parsePortions(portionsText);
  const nothingLeft = snapshot.ingredients.every((i) => i.grams <= 0);
  const valid = parsedPortions.ok && !nothingLeft && Object.values(texts).every((v) => parseIngredient(v).ok);
  const busy = save.isPending || remove.isPending;

  const onSave = () => {
    if (!valid || busy) return;
    const next = buildRecipeEntry({
      id: entry?.id ?? createId('m_'),
      recipeId,
      snapshot,
      meal,
      date,
      createdAt: entry?.createdAt ?? new Date().toISOString(),
    });
    save.mutate(next, { onSuccess: backToDiary });
  };

  const onDelete = () => {
    if (!entry) return;
    const body = t('diary.removeBody', { name: entry.foodName, meal: t(`meal.${entry.meal}`).toLowerCase() });
    Alert.alert(t('diary.remove'), body, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => remove.mutate(entry.id, { onSuccess: backToDiary }),
      },
    ]);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.name} accessibilityRole="header">
        {original.name}
      </Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('recipe.howMuch')}</Text>
        <View style={styles.chips}>
          {QUICK_SCALES.map((s) => (
            <Chip
              key={s}
              label={`${num(s)}×`}
              selected={parsedPortions.ok && portions === s}
              onPress={() => onPortions(input(s))}
            />
          ))}
        </View>
        <FormField
          label={t('recipe.portions')}
          value={portionsText}
          onChangeText={onPortions}
          error={parsedPortions.ok ? undefined : m(parsedPortions.error)}
          selectTextOnFocus
        />
      </View>

      <NutrientTotals nutrients={snapshotTotals(snapshot)} />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('diary.mealDay', { day: day(date, toDateKey(new Date())) })}</Text>
        <Segmented
          options={MEALS.map((v) => ({ value: v, label: t(v === 'snack' ? 'meal.snackShort' : `meal.${v}`) }))}
          value={meal}
          onChange={setMeal}
          accessibilityLabel={t('diary.meal')}
        />
      </View>

      {save.error || remove.error ? <Text style={styles.error}>{t('diary.saveError')}</Text> : null}
      <Button
        label={entry ? t('common.saveChanges') : t('diary.addTo', { meal: t(`meal.${meal}`).toLowerCase() })}
        onPress={onSave}
        disabled={!valid}
        busy={busy}
      />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('recipe.adjust')}</Text>
        <Text style={styles.muted}>{t('recipe.adjustHint')}</Text>
        {snapshot.ingredients.map((i, index) => {
          const text = texts[index] ?? input(i.amount);
          const parsed = parseIngredient(text);
          const name = foodName({ id: i.foodId, name: i.name });
          return (
            <View key={index} style={styles.ingredient}>
              <Text style={styles.ingredientName} numberOfLines={2}>
                {name}
              </Text>
              <View style={styles.amount}>
                <FormField
                  accessibilityLabel={t('recipe.amountOf', { name })}
                  value={text}
                  onChangeText={(v) => onIngredient(index, v)}
                  unit={unit(i.unit, i.amount)}
                  error={parsed.ok ? undefined : m(parsed.error)}
                  selectTextOnFocus
                />
              </View>
            </View>
          );
        })}
        {nothingLeft ? <Text style={styles.error}>{t('recipe.error.noIngredients')}</Text> : null}
      </View>

      {recipe ? (
        <Button
          variant="secondary"
          icon="create-outline"
          label={t('recipe.edit')}
          onPress={() => {
            editRecipe(recipe, input);
            router.push('/recipe');
          }}
        />
      ) : null}
      {entry ? (
        <Button variant="danger" icon="trash-outline" label={t('diary.remove')} onPress={onDelete} disabled={busy} />
      ) : null}
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(5), paddingBottom: spacing(12) },
  name: { color: colors.text, fontSize: 22, fontWeight: '700' },
  section: { gap: spacing(3) },
  sectionTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing(2) },
  muted: { color: colors.muted, fontSize: 13 },
  error: { color: colors.danger },
  ingredient: { flexDirection: 'row', alignItems: 'center', gap: spacing(3) },
  ingredientName: { flex: 1, color: colors.text },
  amount: { width: 150 },
}));
