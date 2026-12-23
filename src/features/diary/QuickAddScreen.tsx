import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { type QuickErrors, type QuickForm, validateQuick } from '@/domain/diary/diary';
import { MEALS, type MealEntry } from '@/domain/diary/types';
import { useI18n } from '@/i18n/useI18n';
import { createId } from '@/lib/id';
import { Button } from '@/ui/components/Button';
import { Chip } from '@/ui/components/Chip';
import { FormField } from '@/ui/components/FormField';
import { StateView } from '@/ui/components/StateView';
import { createStyles, spacing } from '@/ui/theme';

import { backToDiary } from './backToDiary';
import { type DiaryTarget, useDiaryTarget } from './diaryParams';
import { useDeleteMealEntry, useMealEntry, useSaveMealEntry } from './diaryQueries';

/** Calorías sin alimento: nuevo (`?meal&date`) o editar (`?entryId`). */
export function QuickAddScreen() {
  const { t } = useI18n();
  const { entryId } = useLocalSearchParams<{ entryId?: string }>();
  const target = useDiaryTarget();
  const entry = useMealEntry(entryId);
  if (entry.isLoading) return <StateView kind="loading" />;
  if (entryId && !entry.data) return <StateView kind="empty" message={t('diary.entryGone')} />;
  return <Form entry={entry.data ?? undefined} target={entry.data ?? target} />;
}

function Form({ entry, target }: { entry?: MealEntry; target: Pick<DiaryTarget, 'meal' | 'date'> }) {
  const styles = useStyles();
  const { t, m, input, decimal } = useI18n();
  const [meal, setMeal] = useState(target.meal);
  const [form, setForm] = useState<QuickForm>(() => ({
    name: entry?.foodName ?? '',
    kcal: entry ? input(entry.kcal) : '',
    protein: entry?.proteinG ? input(entry.proteinG) : '',
    carbs: entry?.carbsG ? input(entry.carbsG) : '',
    fat: entry?.fatG ? input(entry.fatG) : '',
  }));
  const [errors, setErrors] = useState<QuickErrors>({});
  const save = useSaveMealEntry();
  const remove = useDeleteMealEntry();
  const busy = save.isPending || remove.isPending;

  const submit = () => {
    const result = validateQuick(form, decimal);
    if (!result.ok) return setErrors(result.errors);
    save.mutate(
      {
        id: entry?.id ?? createId('m_'),
        date: target.date,
        meal,
        foodId: null,
        foodName: result.name,
        grams: 1,
        ...result.nutrients,
        createdAt: entry?.createdAt ?? new Date().toISOString(),
      },
      { onSuccess: backToDiary },
    );
  };

  const field = (key: keyof QuickForm, label: string, unit: string) => {
    const error = errors[key];
    return (
      <View style={styles.cell}>
        <FormField
          label={label}
          unit={unit}
          value={form[key]}
          onChangeText={(v) => {
            setForm((f) => ({ ...f, [key]: v }));
            setErrors((e) => ({ ...e, [key]: undefined }));
          }}
          maxLength={6}
          autoFocus={key === 'kcal' && !entry}
          error={error && m(error)}
        />
      </View>
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.muted}>{t('quick.intro')}</Text>
      <View style={styles.row}>
        {field('kcal', t('custom.kcal'), 'kcal')}
        {field('protein', t('macro.protein'), 'g')}
      </View>
      <View style={styles.row}>
        {field('carbs', t('macro.carbs'), 'g')}
        {field('fat', t('macro.fat'), 'g')}
      </View>
      <FormField
        label={t('quick.nameField')}
        keyboardType="default"
        value={form.name}
        onChangeText={(name) => setForm((f) => ({ ...f, name }))}
        placeholder={t('quick.placeholder')}
        maxLength={80}
        error={errors.name && m(errors.name)}
      />
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('diary.meal')}</Text>
        <View style={styles.chips}>
          {MEALS.map((v) => (
            <Chip key={v} label={t(`meal.${v}`)} selected={v === meal} onPress={() => setMeal(v)} />
          ))}
        </View>
      </View>
      {save.isError || remove.isError ? <Text style={styles.error}>{t('diary.saveError')}</Text> : null}
      <Button
        label={entry ? t('common.saveChanges') : t('diary.addTo', { meal: t(`meal.${meal}`).toLowerCase() })}
        onPress={submit}
        busy={busy}
      />
      {entry ? (
        <Button
          variant="danger"
          icon="trash-outline"
          label={t('diary.remove')}
          onPress={() => remove.mutate(entry.id, { onSuccess: backToDiary })}
          disabled={busy}
        />
      ) : null}
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(5), paddingBottom: spacing(12) },
  row: { flexDirection: 'row', gap: spacing(3) },
  cell: { flex: 1 },
  section: { gap: spacing(3) },
  sectionTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing(2) },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  error: { color: colors.danger, textAlign: 'center' },
}));
