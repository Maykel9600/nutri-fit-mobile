import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { type RoutineExercise, validateRoutine } from '@/domain/workouts/routines';
import { useI18n } from '@/i18n/useI18n';
import { createId } from '@/lib/id';
import { Button } from '@/ui/components/Button';
import { FormField } from '@/ui/components/FormField';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { TemplateChips } from './TemplateChips';
import { useRoutineDraft } from './useRoutineDraft';
import { useDeleteRoutine, useExercises, useSaveRoutine } from './workoutQueries';

/** Crear o editar la rutina que haya en el borrador. */
export function RoutineScreen() {
  const styles = useStyles();
  const { t, m, exerciseName } = useI18n();
  const draft = useRoutineDraft();
  const catalog = useExercises();
  const save = useSaveRoutine();
  const remove = useDeleteRoutine();
  const [submitted, setSubmitted] = useState(false);
  const busy = save.isPending || remove.isPending;
  const errors = validateRoutine(draft);

  if (catalog.isPending) return <StateView kind="loading" />;
  if (catalog.isError) return <StateView kind="error" message={t('workout.error.catalog')} onRetry={catalog.refetch} />;
  const byId = new Map(catalog.data.map((e) => [e.id, e]));

  const submit = () => {
    setSubmitted(true);
    if (errors.name || errors.exercises || busy) return;
    save.mutate(
      { id: draft.id ?? createId('r-'), name: draft.name.trim(), exercises: draft.exercises },
      { onSuccess: () => router.back() },
    );
  };

  const onDelete = () =>
    Alert.alert(t('routine.deleteTitle'), t('routine.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => remove.mutate(draft.id!, { onSuccess: () => router.back() }),
      },
    ]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <FormField
        label={t('routine.name')}
        keyboardType="default"
        value={draft.name}
        onChangeText={draft.setName}
        placeholder={t('routine.placeholder')}
        maxLength={40}
        error={submitted && errors.name ? m(errors.name) : undefined}
      />
      {draft.exercises.length === 0 ? <Text style={styles.muted}>{t('routine.empty')}</Text> : null}
      {!draft.id && draft.exercises.length === 0 ? <TemplateChips onPick={draft.start} /> : null}
      {draft.exercises.map((e, index) => {
        const ex = byId.get(e.exerciseId);
        return (
          <ExerciseRow
            key={e.exerciseId}
            exercise={e}
            name={ex ? exerciseName(ex.id, ex.name) : e.exerciseId}
            cardio={ex?.muscleGroup === 'cardio'}
            first={index === 0}
            last={index === draft.exercises.length - 1}
          />
        );
      })}
      <Button
        variant="secondary"
        icon="add"
        label={t('nav.exercisePicker')}
        onPress={() => router.push({ pathname: '/exercise-picker', params: { target: 'routine' } })}
      />
      {submitted && errors.exercises ? <Text style={styles.error}>{m(errors.exercises)}</Text> : null}
      {save.isError || remove.isError ? <Text style={styles.error}>{t('routine.saveError')}</Text> : null}
      <Button label={t('common.save')} onPress={submit} busy={busy} />
      {draft.id ? (
        <Button variant="danger" icon="trash-outline" label={t('common.delete')} onPress={onDelete} disabled={busy} />
      ) : null}
    </ScrollView>
  );
}

interface RowProps {
  exercise: RoutineExercise;
  name: string;
  cardio: boolean;
  first: boolean;
  last: boolean;
}

function ExerciseRow({ exercise: e, name, cardio, first, last }: RowProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const { move, remove, step } = useRoutineDraft();
  const icon = (glyph: 'chevron-up' | 'chevron-down' | 'close', label: string, onPress: () => void, disabled = false) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={styles.icon}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Ionicons name={glyph} size={22} color={disabled ? colors.border : colors.muted} />
    </Pressable>
  );
  const unit = t(cardio ? 'routine.minutes' : 'routine.reps');

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.name}>{name}</Text>
        {icon('chevron-up', t('routine.up', { name }), () => move(e.exerciseId, -1), first)}
        {icon('chevron-down', t('routine.down', { name }), () => move(e.exerciseId, 1), last)}
        {icon('close', t('common.removeName', { name }), () => remove(e.exerciseId))}
      </View>
      <View style={styles.steppers}>
        <Stepper label={t('routine.sets')} name={name} value={e.sets} onStep={(d) => step(e.exerciseId, 'sets', d)} />
        <Stepper label={`${t('routine.from')} (${unit})`} name={name} value={e.repsMin} onStep={(d) => step(e.exerciseId, 'repsMin', d)} />
        <Stepper label={`${t('routine.to')} (${unit})`} name={name} value={e.repsMax} onStep={(d) => step(e.exerciseId, 'repsMax', d)} />
      </View>
    </View>
  );
}

function Stepper({ label, name, value, onStep }: { label: string; name: string; value: number; onStep: (delta: number) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepLabel} numberOfLines={1}>
        {label}
      </Text>
      <View style={styles.stepRow}>
        <Pressable
          onPress={() => onStep(-1)}
          style={styles.stepButton}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={t('routine.less', { field: label, name })}
        >
          <Ionicons name="remove" size={18} color={colors.primary} />
        </Pressable>
        <Text style={styles.stepValue} accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3}>
          {value}
        </Text>
        <Pressable
          onPress={() => onStep(1)}
          style={styles.stepButton}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={t('routine.more', { field: label, name })}
        >
          <Ionicons name="add" size={18} color={colors.primary} />
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(12) },
  muted: { color: colors.muted },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3),
    gap: spacing(2),
  },
  head: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
  icon: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  steppers: { flexDirection: 'row', gap: spacing(3) },
  stepper: { flex: 1, gap: spacing(1) },
  stepLabel: { color: colors.muted, fontSize: 12 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
  },
  stepButton: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  stepValue: { color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
  error: { color: colors.danger, textAlign: 'center' },
}));
