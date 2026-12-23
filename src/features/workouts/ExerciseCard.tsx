import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import Animated, {
  LayoutAnimationConfig,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { type Progression, type RoutineExercise, suggestProgression } from '@/domain/workouts/routines';
import {
  parseReps,
  parseWeight,
  suggestNextSet,
  type MuscleGroup,
  type WorkoutSet,
} from '@/domain/workouts/workouts';
import { useI18n } from '@/i18n/useI18n';
import { haptics } from '@/lib/haptics';
import { pop, rowEnter } from '@/ui/motion';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { formatSet, formatSetsCompact } from './formatSets';

interface Props {
  name: string;
  muscleGroup: MuscleGroup;
  sets: readonly WorkoutSet[];
  lastTime?: { date: string; sets: readonly WorkoutSet[] };
  /** false mientras se carga el historial: el formulario espera para precargar valores. */
  previousReady: boolean;
  prSetIds: ReadonlySet<string>;
  today: string;
  /** Lo que pide la rutina para este ejercicio. */
  target?: RoutineExercise;
  onOpenHistory: () => void;
  onAddSet: (reps: number, weightKg: number) => Promise<unknown>;
  onDeleteSet: (id: string) => void;
  /** Solo para ejercicios añadidos sin series todavía. */
  onRemove?: () => void;
}

export function ExerciseCard(props: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const i18n = useI18n();
  const { t, dayInline } = i18n;
  const { name, muscleGroup, sets, lastTime, prSetIds, onDeleteSet, onRemove } = props;
  const isCardio = muscleGroup === 'cardio';
  const { target } = props;
  const progression = target && suggestProgression(target, lastTime?.sets ?? [], muscleGroup);
  const show = (s: WorkoutSet) => (isCardio ? `${s.reps} min` : formatSet(s, i18n));

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text style={styles.name}>{name}</Text>
          {target ? (
            <Text style={styles.target}>
              {t('routine.target', {
                sets: target.sets,
                range: `${target.repsMin === target.repsMax ? target.repsMin : `${target.repsMin}–${target.repsMax}`} ${isCardio ? 'min' : 'reps'}`,
              })}
              {sets.length > 0 ? ` · ${sets.length}/${target.sets}` : ''}
            </Text>
          ) : null}
          <Text style={styles.muted}>
            {t(`muscle.${muscleGroup}`)}
            {lastTime && lastTime.sets.length > 0
              ? ` · ${dayInline(lastTime.date, props.today)}: ${
                  isCardio ? lastTime.sets.map((s) => `${s.reps} min`).join(', ') : formatSetsCompact(lastTime.sets, i18n)
                }`
              : ` · ${t('workout.firstTime')}`}
          </Text>
        </View>
        <Pressable onPress={props.onOpenHistory} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('history.open', { name })}>
          <Ionicons name="trending-up" size={22} color={colors.primary} />
        </Pressable>
        {onRemove ? (
          <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.removeName', { name })}>
            <Ionicons name="close" size={22} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      {progression && sets.length === 0 ? (
        <Text style={styles.suggestion}>
          <Text style={styles.suggestionStrong}>
            {t('routine.today', { set: formatSet(progression, i18n) })}
          </Text>{' '}
          {i18n.m(progression.reason)}
        </Text>
      ) : null}

      <LayoutAnimationConfig skipEntering>
        {sets.map((s, i) => {
          const pr = prSetIds.has(s.id);
          return (
            <Animated.View key={s.id} entering={rowEnter} style={styles.setRow}>
              <Text style={styles.setIndex}>{i + 1}</Text>
              <Text style={styles.setText}>{show(s)}</Text>
              {pr ? (
                <RecordBadge />
              ) : null}
              <View style={styles.flex} />
              <Pressable
                onPress={() => onDeleteSet(s.id)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={t('workout.deleteSet', { n: i + 1, set: show(s) })}
              >
                <Ionicons name="trash-outline" size={18} color={colors.muted} />
              </Pressable>
            </Animated.View>
          );
        })}
      </LayoutAnimationConfig>

      {props.previousReady ? (
        <AddSetForm
          isCardio={isCardio}
          exerciseName={name}
          sets={sets}
          lastTime={lastTime?.sets ?? []}
          progression={progression}
          onAdd={props.onAddSet}
        />
      ) : null}
    </View>
  );
}

function RecordBadge() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const scale = useSharedValue(0.8);

  useEffect(() => {
    scale.set(withSpring(1, pop));
  }, [scale]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={[styles.prBadge, animated]} accessibilityLabel={t('workout.personalRecord')}>
      <Ionicons name="trophy" size={12} color={colors.warning} />
      <Text style={styles.prText}>{t('workout.record')}</Text>
    </Animated.View>
  );
}

function AddSetForm({
  isCardio,
  exerciseName,
  sets,
  lastTime,
  progression,
  onAdd,
}: {
  isCardio: boolean;
  exerciseName: string;
  sets: readonly WorkoutSet[];
  lastTime: readonly WorkoutSet[];
  progression?: Progression;
  onAdd: Props['onAddSet'];
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, m, input, decimal } = useI18n();
  const toInput = (n: number | undefined) => (n ? input(n) : '');
  // Con rutina, la primera serie parte de lo que toca hoy; las demás, de la que se acaba de hacer.
  const first = sets.length === 0 && progression ? progression : suggestNextSet(sets, lastTime);
  const [weight, setWeight] = useState(() => toInput(first?.weightKg));
  const [reps, setReps] = useState(() => toInput(first?.reps));
  const [error, setError] = useState<{ field: 'weight' | 'reps'; message: string }>();
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const r = parseReps(reps);
    const w = isCardio ? ({ ok: true, value: 0 } as const) : parseWeight(weight, decimal);
    if (!w.ok) return setError({ field: 'weight', message: m(w.error) });
    if (!r.ok) return setError({ field: 'reps', message: isCardio ? t('workout.error.minutes') : m(r.error) });
    setError(undefined);
    setSaving(true);
    try {
      await onAdd(r.value, w.value);
      haptics.tick();
      // Propone la serie siguiente sin desmontar el campo: el teclado sigue abierto.
      const next = suggestNextSet([...sets, { reps: r.value, weightKg: w.value }], lastTime);
      setWeight(toInput(next?.weightKg));
      setReps(toInput(next?.reps));
    } catch {
      setError({ field: 'reps', message: t('workout.error.saveSet') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <View style={styles.formRow}>
        {!isCardio ? (
          <View style={[styles.inputBox, error?.field === 'weight' && styles.inputError]}>
            <TextInput
              value={weight}
              onChangeText={setWeight}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={colors.muted}
              style={styles.input}
              accessibilityLabel={t('workout.a11y.weight', { name: exerciseName })}
              returnKeyType="next"
            />
            <Text style={styles.unit}>kg</Text>
          </View>
        ) : null}
        <View style={[styles.inputBox, error?.field === 'reps' && styles.inputError]}>
          <TextInput
            value={reps}
            onChangeText={setReps}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel={t(isCardio ? 'workout.a11y.minutes' : 'workout.a11y.reps', { name: exerciseName })}
            onSubmitEditing={submit}
            returnKeyType="done"
          />
          <Text style={styles.unit}>{isCardio ? 'min' : 'reps'}</Text>
        </View>
        <Pressable
          onPress={submit}
          disabled={saving}
          style={({ pressed }) => [styles.addButton, (pressed || saving) && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={t('workout.a11y.addSet', { name: exerciseName })}
        >
          <Ionicons name="add" size={22} color={colors.onPrimary} />
          <Text style={styles.addText}>{t('workout.set')}</Text>
        </Pressable>
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error.message}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(2),
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing(3), marginBottom: spacing(1) },
  flex: { flex: 1 },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13, marginTop: 2 },
  target: { color: colors.primary, fontSize: 13, fontWeight: '600', marginTop: 2 },
  suggestion: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  suggestionStrong: { color: colors.text, fontWeight: '700' },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    paddingVertical: spacing(1.5),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  setIndex: { color: colors.muted, width: 18, textAlign: 'center', fontWeight: '600' },
  setText: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'] },
  prBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.warningSoft,
    borderRadius: 999,
    paddingHorizontal: spacing(2),
    paddingVertical: 2,
  },
  prText: { color: colors.warning, fontSize: 11, fontWeight: '700' },
  form: { gap: spacing(1.5), marginTop: spacing(1) },
  formRow: { flexDirection: 'row', gap: spacing(2) },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.bg,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing(3),
  },
  inputError: { borderColor: colors.danger },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: spacing(2.5), textAlign: 'right' },
  unit: { color: colors.muted, marginLeft: spacing(1.5) },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: colors.primary,
    borderRadius: radius,
    paddingHorizontal: spacing(3),
  },
  addText: { color: colors.onPrimary, fontWeight: '700' },
  pressed: { opacity: 0.7 },
  error: { color: colors.danger, fontSize: 12 },
}));
