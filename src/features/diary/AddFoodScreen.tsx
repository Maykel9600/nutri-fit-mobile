import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, Text, View } from 'react-native';

import { toDateKey } from '@/domain/diary/dates';
import { buildMealEntry, editMealEntry, parseAmount, quickPortions } from '@/domain/diary/diary';
import { MEALS, type MealEntry, type MealType } from '@/domain/diary/types';
import { isUserFood } from '@/domain/foods/customFood';
import { amountUnits, baseUnitOf, defaultAmount, isBaseUnit, nutrientsForGrams, toBaseAmount } from '@/domain/foods/portion';
import type { AmountUnit, StoredFood } from '@/domain/foods/types';
import { useRecipeDraft } from '@/features/recipes/useRecipeDraft';
import { useI18n } from '@/i18n/useI18n';
import { createId } from '@/lib/id';
import { Button } from '@/ui/components/Button';
import { Chip } from '@/ui/components/Chip';
import { FormField } from '@/ui/components/FormField';
import { NutrientTotals } from '@/ui/components/NutrientTotals';
import { Segmented } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { createStyles, spacing, useTheme } from '@/ui/theme';

import { backToDiary } from './backToDiary';
import { type DiaryTarget, useDiaryTarget } from './diaryParams';
import { useDeleteMealEntry, useMealEntry, useSaveMealEntry, useStoredFood } from './diaryQueries';

/**
 * Elegir la cantidad de un alimento: para el diario (`?foodId&meal&date`), para una receta
 * (`?foodId&pick=recipe`) o para editar una entrada (`?entryId`).
 * Un componente exterior carga los datos y el formulario recibe valores iniciales ya resueltos.
 */
export function AddFoodScreen() {
  const { t } = useI18n();
  const { foodId, entryId } = useLocalSearchParams<{ foodId?: string; entryId?: string }>();
  const target = useDiaryTarget();
  const entry = useMealEntry(entryId);
  const food = useStoredFood(entryId ? (entry.data?.foodId ?? undefined) : foodId);

  if (!foodId && !entryId) return <StateView kind="error" message={t('diary.missingFood')} />;
  if (entry.isLoading || food.isLoading) return <StateView kind="loading" />;
  if (entry.isError || food.isError) {
    return (
      <StateView
        kind="error"
        message={t('diary.foodLoadError')}
        onRetry={() => void Promise.all([entry.refetch(), food.refetch()])}
      />
    );
  }
  if (entryId && !entry.data) return <StateView kind="empty" message={t('diary.entryGone')} />;
  if (!food.data) return <StateView kind="empty" message={t('diary.foodGone')} />;

  return (
    <PortionForm
      // Tras editar un alimento propio cambian sus unidades: se empieza de nuevo.
      key={`${food.data.servingG}-${food.data.baseUnit}-${food.data.servingUnit}`}
      food={food.data}
      entry={entry.data ?? undefined}
      target={entry.data ? { meal: entry.data.meal, date: entry.data.date } : target}
    />
  );
}

/** Cantidad inicial. Si la porción del alimento cambió desde que se registró, se muestra en g o ml. */
function initialAmount(food: StoredFood, entry?: MealEntry): { amount: number; unit: AmountUnit } {
  if (!entry) return defaultAmount(food);
  const { amount, unit, grams } = entry;
  const usable = amount && unit && amountUnits(food).includes(unit) && toBaseAmount(food, amount, unit) === grams;
  return usable ? { amount, unit } : { amount: grams, unit: baseUnitOf(food) };
}

interface FormProps {
  food: StoredFood;
  entry?: MealEntry;
  target: DiaryTarget;
}

function PortionForm({ food, entry, target }: FormProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, m, num, input, day, amount: fmtAmount, unit: unitLabel, foodName, decimal } = useI18n();
  const [initial] = useState(() => initialAmount(food, entry));
  const [text, setText] = useState(() => input(initial.amount));
  const [unit, setUnit] = useState<AmountUnit>(initial.unit);
  const [meal, setMeal] = useState<MealType>(target.meal);
  const [submitted, setSubmitted] = useState(false);
  const save = useSaveMealEntry();
  const remove = useDeleteMealEntry();
  const addIngredient = useRecipeDraft((s) => s.addIngredient);

  const forRecipe = target.pick === 'recipe';
  const base = baseUnitOf(food);
  const units = amountUnits(food);
  const parsed = parseAmount(text, food, unit, decimal);
  const showError = !parsed.ok && (submitted || text.trim() !== '');
  const busy = save.isPending || remove.isPending;

  const buildEntry = (grams: number, amount: number): MealEntry => {
    const next = buildMealEntry({
      id: entry?.id ?? createId('m_'),
      food,
      grams,
      amount,
      unit,
      meal,
      date: target.date,
      createdAt: entry?.createdAt ?? new Date().toISOString(),
    });
    return entry ? editMealEntry(entry, next) : next;
  };
  const unchanged = entry && parsed.ok && parsed.grams === entry.grams;

  /** Cambiar de unidad conserva la cantidad: 2 scoops de 30 g pasan a 60 g. */
  const onUnit = (next: AmountUnit) => {
    if (next === unit) return;
    if (parsed.ok) setText(input(isBaseUnit(next) ? parsed.grams : parsed.grams / (food.servingG ?? 1)));
    setUnit(next);
  };

  const onSubmit = () => {
    setSubmitted(true);
    if (!parsed.ok || busy) return;
    if (forRecipe) {
      addIngredient(food, input(parsed.amount), unit);
      router.dismissTo('/recipe');
      return;
    }
    save.mutate(buildEntry(parsed.grams, parsed.amount), { onSuccess: backToDiary });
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
      <View style={styles.foodCard}>
        {food.imageUrl ? (
          <Image source={{ uri: food.imageUrl }} style={styles.thumb} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <Ionicons name="nutrition-outline" size={24} color={colors.muted} />
          </View>
        )}
        <View style={styles.foodInfo}>
          <Text style={styles.foodName}>{foodName(food)}</Text>
          <Text style={styles.muted}>
            {food.brand ? `${food.brand} · ` : ''}
            {t('food.per', { kcal: num(food.per100g.kcal), unit: base })}
          </Text>
        </View>
        {isUserFood(food) ? (
          <Pressable
            onPress={() => router.push({ pathname: '/custom-food', params: { foodId: food.id } })}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('food.editOwn')}
          >
            <Ionicons name="create-outline" size={24} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('nav.amount')}</Text>
        <View style={styles.chips}>
          {quickPortions(food).map((p) => (
            <Chip
              key={`${p.amount}-${p.unit}`}
              label={isBaseUnit(p.unit) ? fmtAmount(p.amount, p.unit) : `${fmtAmount(p.amount, p.unit)} (${num(p.grams)} ${base})`}
              selected={parsed.ok && unit === p.unit && parsed.amount === p.amount}
              onPress={() => {
                setUnit(p.unit);
                setText(input(p.amount));
              }}
            />
          ))}
        </View>
        {units.length > 1 ? (
          <Segmented
            options={units.map((u) => ({ value: u, label: unitLabel(u) }))}
            value={unit}
            onChange={onUnit}
            accessibilityLabel={t('diary.unit')}
          />
        ) : null}
        <FormField
          label={t('diary.amountIn', { unit: unitLabel(unit, 2) })}
          unit={parsed.ok && !isBaseUnit(unit) ? `= ${num(parsed.grams)} ${base}` : unitLabel(unit, 2)}
          value={text}
          onChangeText={setText}
          error={showError && !parsed.ok ? m(parsed.error) : undefined}
          selectTextOnFocus
          returnKeyType="done"
          onSubmitEditing={onSubmit}
        />
      </View>

      {forRecipe ? null : (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('diary.mealDay', { day: day(target.date, toDateKey(new Date())) })}</Text>
          <Segmented
            options={MEALS.map((v) => ({ value: v, label: t(v === 'snack' ? 'meal.snackShort' : `meal.${v}`) }))}
            value={meal}
            onChange={setMeal}
            accessibilityLabel={t('diary.meal')}
          />
        </View>
      )}

      <NutrientTotals nutrients={unchanged ? entry : nutrientsForGrams(food.per100g, parsed.ok ? parsed.grams : 0)} />

      {save.error || remove.error ? <Text style={styles.error}>{t('diary.saveError')}</Text> : null}

      <Button
        label={
          forRecipe
            ? t('recipe.addToRecipe')
            : entry
              ? t('common.saveChanges')
              : t('diary.addTo', { meal: t(`meal.${meal}`).toLowerCase() })
        }
        onPress={onSubmit}
        busy={busy}
      />
      {entry ? (
        <Button variant="danger" icon="trash-outline" label={t('diary.remove')} onPress={onDelete} disabled={busy} />
      ) : null}
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(5), paddingBottom: spacing(12) },
  foodCard: { flexDirection: 'row', gap: spacing(3), alignItems: 'center' },
  thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: colors.card },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  foodInfo: { flex: 1, gap: 2 },
  foodName: { color: colors.text, fontSize: 18, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 13 },
  section: { gap: spacing(3) },
  sectionTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing(2) },
  error: { color: colors.danger, textAlign: 'center' },
}));
