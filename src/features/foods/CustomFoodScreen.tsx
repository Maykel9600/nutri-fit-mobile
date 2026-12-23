import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';

import { EXCLUSIONS } from '@/domain/diet/types';
import {
  type CustomFoodErrors,
  type CustomFoodForm,
  customFoodToForm,
  DEFAULT_SERVING,
  EMPTY_CUSTOM_FOOD,
  type ServingKind,
  validateCustomFood,
} from '@/domain/foods/customFood';
import { nutrientsForGrams } from '@/domain/foods/portion';
import type { StoredFood } from '@/domain/foods/types';
import { useDiaryTarget } from '@/features/diary/diaryParams';
import { useStoredFood } from '@/features/diary/diaryQueries';
import { useI18n } from '@/i18n/useI18n';
import { createId } from '@/lib/id';
import { Button } from '@/ui/components/Button';
import { Chip } from '@/ui/components/Chip';
import { FormField } from '@/ui/components/FormField';
import { NutrientTotals } from '@/ui/components/NutrientTotals';
import { Segmented } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { createStyles, spacing } from '@/ui/theme';

import { useArchiveCustomFood, useSaveCustomFood } from './foodQueries';

const KINDS: readonly ServingKind[] = ['g', 'ml', 'unit', 'scoop'];
const PER_SERVING = {
  g: 'custom.perServing',
  ml: 'custom.perServing',
  unit: 'custom.perUnit',
  scoop: 'custom.perScoop',
} as const;

/** Crear (`?name` opcional y destino del diario) o editar (`?foodId`) un alimento propio. */
export function CustomFoodScreen() {
  const { t } = useI18n();
  const { foodId } = useLocalSearchParams<{ foodId?: string }>();
  const food = useStoredFood(foodId);

  if (food.isLoading) return <StateView kind="loading" />;
  if (food.isError) {
    return <StateView kind="error" message={t('diary.foodLoadError')} onRetry={() => void food.refetch()} />;
  }
  if (foodId && !food.data) return <StateView kind="empty" message={t('diary.foodGone')} />;
  return <FoodForm existing={food.data ?? undefined} />;
}

function FoodForm({ existing }: { existing?: StoredFood }) {
  const styles = useStyles();
  const { t, m, num, input, decimal } = useI18n();
  const target = useDiaryTarget();
  const { name } = useLocalSearchParams<{ name?: string }>();
  const [form, setForm] = useState<CustomFoodForm>(() =>
    existing ? customFoodToForm(existing, (n) => input(n, 4)) : { ...EMPTY_CUSTOM_FOOD, name: name ?? '' },
  );
  const [submitted, setSubmitted] = useState(false);
  const save = useSaveCustomFood();
  const archive = useArchiveCustomFood();
  const busy = save.isPending || archive.isPending;

  const result = validateCustomFood(form, decimal);
  const errors: CustomFoodErrors = submitted && !result.ok ? result.errors : {};
  const errorOf = (field: keyof CustomFoodForm) => {
    const error = errors[field];
    return error && m(error);
  };
  const set = (patch: Partial<CustomFoodForm>) => setForm((f) => ({ ...f, ...patch }));
  const base = form.servingKind === 'ml' ? 'ml' : 'g';

  const onSave = () => {
    setSubmitted(true);
    if (!result.ok || busy) return;
    const sourceId = existing?.sourceId ?? createId('u-');
    save.mutate(
      { ...result.food, id: `custom:${sourceId}`, source: 'custom', sourceId },
      {
        onSuccess: (food) => {
          if (existing) router.back();
          else router.replace({ pathname: '/add-food', params: { foodId: food.id, ...target } });
        },
      },
    );
  };

  const onDelete = () => {
    if (!existing) return;
    Alert.alert(t('custom.deleteTitle'), t('custom.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => archive.mutate(existing.id, { onSuccess: () => router.dismiss(2) }),
      },
    ]);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <FormField
        label={t('custom.name')}
        keyboardType="default"
        value={form.name}
        onChangeText={(v) => set({ name: v })}
        placeholder={t('custom.namePlaceholder')}
        error={errorOf('name')}
      />
      <FormField
        label={t('custom.brand')}
        keyboardType="default"
        value={form.brand}
        onChangeText={(v) => set({ brand: v })}
      />

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('custom.portion')}</Text>
        <View style={styles.chips}>
          {KINDS.map((k) => (
            <Chip
              key={k}
              label={t(`custom.kind.${k}`)}
              selected={form.servingKind === k}
              onPress={() => {
                // Propone un tamaño razonable, sin pisar uno que ya se haya escrito.
                const untouched = form.servingSize === DEFAULT_SERVING[form.servingKind];
                set({ servingKind: k, ...(untouched ? { servingSize: DEFAULT_SERVING[k] } : {}) });
              }}
            />
          ))}
        </View>
        <FormField
          label={t(`custom.size.${form.servingKind}`)}
          unit={base}
          value={form.servingSize}
          onChangeText={(v) => set({ servingSize: v })}
          error={errorOf('servingSize')}
          selectTextOnFocus
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('custom.values')}</Text>
        <Segmented
          options={[
            { value: 'per100', label: t('custom.per100', { unit: base }) },
            { value: 'perServing', label: t(PER_SERVING[form.servingKind]) },
          ]}
          value={form.basis}
          onChange={(basis) => set({ basis })}
          accessibilityLabel={t('custom.basis')}
        />
        <View style={styles.row}>
          <View style={styles.cell}>
            <FormField
              label={t('custom.kcal')}
              unit="kcal"
              value={form.kcal}
              onChangeText={(v) => set({ kcal: v })}
              error={errorOf('kcal')}
            />
          </View>
          <View style={styles.cell}>
            <FormField
              label={t('macro.protein')}
              unit="g"
              value={form.protein}
              onChangeText={(v) => set({ protein: v })}
              error={errorOf('protein')}
            />
          </View>
        </View>
        <View style={styles.row}>
          <View style={styles.cell}>
            <FormField
              label={t('macro.carbs')}
              unit="g"
              value={form.carbs}
              onChangeText={(v) => set({ carbs: v })}
              error={errorOf('carbs')}
            />
          </View>
          <View style={styles.cell}>
            <FormField
              label={t('macro.fat')}
              unit="g"
              value={form.fat}
              onChangeText={(v) => set({ fat: v })}
              error={errorOf('fat')}
            />
          </View>
        </View>
        <FormField
          label={t('custom.fiber')}
          unit="g"
          value={form.fiber}
          onChangeText={(v) => set({ fiber: v })}
          error={errorOf('fiber')}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('custom.diet')}</Text>
        <View style={styles.chips}>
          {EXCLUSIONS.map((e) => (
            <Chip
              key={e}
              label={t(`diet.exclusion.${e}`)}
              selected={form.diet[e] === true}
              onPress={() => set({ diet: { ...form.diet, [e]: form.diet[e] ? undefined : true } })}
            />
          ))}
        </View>
        <Text style={styles.muted}>{t('custom.dietHint')}</Text>
      </View>

      {result.ok ? (
        <NutrientTotals
          title={`${t(PER_SERVING[form.servingKind])} (${num(result.food.servingG ?? 0)} ${base})`}
          nutrients={nutrientsForGrams(result.food.per100g, result.food.servingG ?? 0)}
        />
      ) : null}

      {submitted && !result.ok ? <Text style={styles.error}>{t('profile.checkFields')}</Text> : null}
      {save.error || archive.error ? <Text style={styles.error}>{t('custom.saveError')}</Text> : null}
      <Button label={t('custom.create')} onPress={onSave} busy={busy} />
      {existing ? (
        <Button variant="danger" icon="trash-outline" label={t('common.delete')} onPress={onDelete} disabled={busy} />
      ) : null}
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(5), paddingBottom: spacing(12) },
  section: { gap: spacing(3) },
  sectionTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing(2) },
  row: { flexDirection: 'row', gap: spacing(3) },
  cell: { flex: 1 },
  muted: { color: colors.muted, fontSize: 13 },
  error: { color: colors.danger, textAlign: 'center' },
}));
