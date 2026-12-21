import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { formatDayLabel, toDateKey } from '@/domain/diary/dates';
import { buildMealEntry, parseGrams, quickPortions } from '@/domain/diary/diary';
import { MEALS, mealLabel, type MealEntry, type MealType } from '@/domain/diary/types';
import { nutrientsForGrams } from '@/domain/foods/portion';
import type { StoredFood } from '@/domain/foods/types';
import { createId } from '@/lib/id';
import { NumberField } from '@/ui/components/NumberField';
import { Segmented } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { colors, radius, spacing } from '@/ui/theme';

import { useDeleteMealEntry, useMealEntry, useSaveMealEntry, useStoredFood } from './diaryQueries';
import { useDiaryTarget } from './diaryParams';

const MEAL_OPTIONS = MEALS.map((m) => ({ value: m.value, label: m.short }));
const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

/** Vuelve al diario cerrando buscador / escáner. */
function backToDiary() {
  if (router.canDismiss()) router.dismissAll();
  else router.back();
}

/**
 * Añadir (`?foodId&meal&date`) o editar (`?entryId`) una entrada del diario.
 * Un componente exterior carga los datos y el formulario recibe valores iniciales ya resueltos.
 */
export function AddFoodScreen() {
  const { foodId, entryId } = useLocalSearchParams<{ foodId?: string; entryId?: string }>();
  const target = useDiaryTarget();
  const entry = useMealEntry(entryId);
  const food = useStoredFood(entryId ? entry.data?.foodId : foodId);

  if (!foodId && !entryId) return <StateView kind="error" message="Falta el alimento a añadir." />;
  if (entry.isLoading || food.isLoading) return <StateView kind="loading" />;
  if (entry.isError || food.isError) {
    return (
      <StateView
        kind="error"
        message="No se pudo leer el alimento del dispositivo."
        onRetry={() => void Promise.all([entry.refetch(), food.refetch()])}
      />
    );
  }
  if (entryId && !entry.data) return <StateView kind="empty" message="Esta entrada ya no existe en el diario." />;
  if (!food.data) return <StateView kind="empty" message="No encontramos este alimento en el dispositivo." />;

  return (
    <PortionForm
      food={food.data}
      entry={entry.data ?? undefined}
      meal={entry.data?.meal ?? target.meal}
      date={entry.data?.date ?? target.date}
    />
  );
}

interface FormProps {
  food: StoredFood;
  entry?: MealEntry;
  meal: MealType;
  date: string;
}

function PortionForm({ food, entry, meal: initialMeal, date }: FormProps) {
  const portions = quickPortions(food.servingG);
  const [gramsText, setGramsText] = useState(() => fmt(entry?.grams ?? portions[0].grams));
  const [meal, setMeal] = useState<MealType>(initialMeal);
  const [submitted, setSubmitted] = useState(false);
  const save = useSaveMealEntry();
  const remove = useDeleteMealEntry();

  const parsed = parseGrams(gramsText);
  const preview = nutrientsForGrams(food.per100g, parsed.ok ? parsed.grams : 0);
  const showError = !parsed.ok && (submitted || gramsText.trim() !== '');
  const busy = save.isPending || remove.isPending;

  const onSave = () => {
    setSubmitted(true);
    if (!parsed.ok || busy) return;
    const next = buildMealEntry({
      id: entry?.id ?? createId('m_'),
      food,
      grams: parsed.grams,
      meal,
      date,
      createdAt: entry?.createdAt ?? new Date().toISOString(),
    });
    save.mutate(next, { onSuccess: backToDiary });
  };

  const onDelete = () => {
    if (!entry) return;
    Alert.alert('Eliminar del diario', `¿Quitar «${entry.foodName}» de ${mealLabel(entry.meal).toLowerCase()}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => remove.mutate(entry.id, { onSuccess: backToDiary }) },
    ]);
  };

  const error = save.error ?? remove.error;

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
          <Text style={styles.foodName}>{food.name}</Text>
          <Text style={styles.muted}>
            {food.brand ? `${food.brand} · ` : ''}
            {food.per100g.kcal} kcal / 100 g
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Cantidad</Text>
        <View style={styles.chips}>
          {portions.map((p) => {
            const selected = parsed.ok && parsed.grams === p.grams;
            return (
              <Pressable
                key={p.label}
                onPress={() => setGramsText(fmt(p.grams))}
                style={[styles.chip, selected && styles.chipSelected]}
                accessibilityRole="button"
                accessibilityState={{ selected }}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <NumberField
          label="Gramos"
          unit="g"
          value={gramsText}
          onChangeText={setGramsText}
          error={showError && !parsed.ok ? parsed.error : undefined}
          selectTextOnFocus
          returnKeyType="done"
          onSubmitEditing={onSave}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Comida · {formatDayLabel(date, toDateKey(new Date()))}</Text>
        <Segmented options={MEAL_OPTIONS} value={meal} onChange={setMeal} accessibilityLabel="Comida del día" />
      </View>

      <View style={styles.totals} accessibilityLiveRegion="polite">
        <View style={styles.kcalBox}>
          <Text style={styles.kcal}>{preview.kcal}</Text>
          <Text style={styles.muted}>kcal</Text>
        </View>
        <Macro label="Proteína" value={preview.proteinG} color={colors.protein} />
        <Macro label="Carbos" value={preview.carbsG} color={colors.carbs} />
        <Macro label="Grasa" value={preview.fatG} color={colors.fat} />
      </View>

      {error ? <Text style={styles.error}>No se pudo guardar en el dispositivo. Inténtalo de nuevo.</Text> : null}

      <Pressable
        onPress={onSave}
        disabled={busy}
        style={({ pressed }) => [styles.primary, (pressed || busy) && styles.pressed]}
        accessibilityRole="button"
      >
        <Text style={styles.primaryText}>{entry ? 'Guardar cambios' : `Añadir a ${mealLabel(meal).toLowerCase()}`}</Text>
      </Pressable>

      {entry ? (
        <Pressable onPress={onDelete} disabled={busy} style={styles.danger} accessibilityRole="button">
          <Ionicons name="trash-outline" size={18} color={colors.danger} />
          <Text style={styles.dangerText}>Eliminar del diario</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

function Macro({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.macro}>
      <Text style={[styles.macroValue, { color }]}>{fmt(value)} g</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
  chip: {
    paddingVertical: spacing(2),
    paddingHorizontal: spacing(3),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  chipText: { color: colors.text },
  chipTextSelected: { color: colors.primary, fontWeight: '600' },
  totals: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(2),
  },
  kcalBox: { flex: 1.2, alignItems: 'center' },
  kcal: { color: colors.primary, fontSize: 28, fontWeight: '700' },
  macro: { flex: 1, alignItems: 'center', gap: 2 },
  macroValue: { fontWeight: '700', fontSize: 16 },
  error: { color: colors.danger, textAlign: 'center' },
  primary: { backgroundColor: colors.primary, borderRadius: radius, paddingVertical: spacing(4), alignItems: 'center' },
  pressed: { opacity: 0.7 },
  primaryText: { color: colors.bg, fontWeight: '700', fontSize: 16 },
  danger: { flexDirection: 'row', gap: spacing(2), justifyContent: 'center', alignItems: 'center', padding: spacing(3) },
  dangerText: { color: colors.danger, fontWeight: '600' },
});
