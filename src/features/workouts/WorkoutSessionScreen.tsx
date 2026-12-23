import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import type { SetWithExercise, WorkoutSession } from '@/domain/workouts/workouts';
import { toDateKey } from '@/domain/diary/dates';
import {
  groupByExercise,
  personalRecordSetIds,
  summarizeSession,
} from '@/domain/workouts/workouts';
import { ROUTINE_LIMITS } from '@/domain/workouts/routines';
import { useI18n } from '@/i18n/useI18n';
import { Button } from '@/ui/components/Button';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { useSettings } from '@/state/settings';

import { ExerciseCard } from './ExerciseCard';
import { RestBar } from './RestBar';
import { sessionDisplayName } from './sessionName';
import { WorkoutDoneModal, type WorkoutResult } from './WorkoutDoneModal';
import { useRestTimer } from './useRestTimer';
import { useRoutineDraft } from './useRoutineDraft';
import { usePendingExercises, useSkippedExercises, useWorkoutDraft } from './useWorkoutDraft';
import {
  useAddSet,
  useDeleteSet,
  useDeleteWorkout,
  useExercises,
  useFinishWorkout,
  usePreviousPerformance,
  useRenameWorkout,
  useRoutines,
  useWorkoutSession,
} from './workoutQueries';

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Cargador: la sesión llega de SQLite y el formulario se monta con sus datos ya disponibles. */
export function WorkoutSessionScreen() {
  const { t } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useWorkoutSession(id);

  if (query.isPending) return <StateView kind="loading" />;
  if (query.isError) return <StateView kind="error" message={t('workout.error.load')} onRetry={query.refetch} />;
  if (!query.data) return <StateView kind="empty" message={t('workout.gone')} />;
  return <SessionEditor session={query.data.session} sets={query.data.sets} />;
}

function SessionEditor({ session, sets }: { session: WorkoutSession; sets: SetWithExercise[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, int, day, exerciseName } = useI18n();
  const today = toDateKey(new Date());
  const [name, setName] = useState(session.name);
  const [result, setResult] = useState<WorkoutResult>();
  const pendingIds = usePendingExercises(session.id);
  const skippedIds = useSkippedExercises(session.id);
  const { remove: removePending, skip, clear: clearDraft } = useWorkoutDraft();
  const restSec = useSettings((s) => s.restSec);
  const startRest = useRestTimer((s) => s.start);
  const stopRest = useRestTimer((s) => s.stop);
  const editRoutine = useRoutineDraft((s) => s.start);
  const routines = useRoutines();
  const routine = routines.data?.find((r) => r.id === session.routineId);
  const targets = new Map(routine?.exercises.map((e) => [e.exerciseId, e]));
  const exercises = useExercises();

  const addSet = useAddSet();
  const deleteSet = useDeleteSet();
  const rename = useRenameWorkout();
  const finish = useFinishWorkout();
  const remove = useDeleteWorkout();

  // Primero la rutina, en su orden; después lo hecho por libre y lo añadido que aún no tiene series.
  const blocks = useMemo(() => {
    const done = new Map(groupByExercise(sets).map((b) => [b.exerciseId, b.sets]));
    const planned = (routine?.exercises ?? [])
      .map((e) => e.exerciseId)
      .filter((eid) => done.has(eid) || (!session.completed && !skippedIds.includes(eid)));
    const ids = new Set([...planned, ...done.keys(), ...pendingIds]);
    return [...ids].map((exerciseId) => ({ exerciseId, sets: done.get(exerciseId) ?? [] }));
  }, [sets, pendingIds, skippedIds, routine, session.completed]);

  const exerciseIds = useMemo(() => blocks.map((b) => b.exerciseId), [blocks]);
  const previous = usePreviousPerformance(session.id, exerciseIds);
  const prIds = useMemo(() => personalRecordSetIds(sets, previous.records), [sets, previous.records]);
  const summary = summarizeSession(sets);
  const derivedName = sessionDisplayName({ name: '', muscleGroups: sets.map((s) => s.muscleGroup) }, t);

  const exerciseInfo = (exerciseId: string) => {
    const fromSet = sets.find((s) => s.exerciseId === exerciseId);
    if (fromSet) return { name: exerciseName(exerciseId, fromSet.exerciseName), muscleGroup: fromSet.muscleGroup };
    const ex = exercises.data?.find((e) => e.id === exerciseId);
    return ex ? { name: exerciseName(ex.id, ex.name), muscleGroup: ex.muscleGroup } : undefined;
  };

  const commitName = () => {
    const trimmed = name.trim();
    if (trimmed !== session.name) rename.mutate({ id: session.id, name: trimmed });
  };

  const onFinish = () => {
    if (sets.length === 0) {
      Alert.alert(t('workout.emptyTitle'), t('workout.emptyBody'));
      return;
    }
    const finalName = name.trim() || derivedName;
    finish.mutate(
      { id: session.id, date: session.date, name: finalName },
      {
        onSuccess: () => {
          clearDraft(session.id);
          stopRest();
          setResult({ ...summary, name: finalName, records: prIds.size });
        },
        onError: () => Alert.alert(t('common.saveError'), t('common.tryAgain')),
      },
    );
  };

  const onDelete = () =>
    Alert.alert(t('workout.deleteTitle'), t('workout.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () =>
          remove.mutate(session.id, {
            onSuccess: () => {
              clearDraft(session.id);
              stopRest();
              router.back();
            },
          }),
      },
    ]);

  /** Una rutina con lo que se hizo: mismas series y un rango a partir de esas repeticiones. */
  const saveAsRoutine = () => {
    editRoutine({
      name: name.trim() || derivedName,
      exercises: blocks.map((b) => {
        const reps = b.sets.map((s) => s.reps);
        const repsMin = Math.min(...reps);
        return {
          exerciseId: b.exerciseId,
          sets: Math.min(ROUTINE_LIMITS.setsMax, b.sets.length),
          repsMin,
          repsMax: Math.min(ROUTINE_LIMITS.repsMax, Math.max(...reps, repsMin + 2)),
        };
      }),
    });
    router.push('/routine');
  };

  const finishedInfo = session.completed
    ? session.finishedAt
      ? t('workout.completedAt', { time: timeOf(session.finishedAt) })
      : t('workout.completed')
    : t('workout.since', { time: timeOf(session.startedAt) });

  return (
    <>
      <Stack.Screen options={{ title: t(session.completed ? 'nav.workout' : 'workout.inProgress') }} />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <View style={styles.headerCard}>
          <TextInput
            value={name}
            onChangeText={setName}
            onBlur={commitName}
            placeholder={derivedName}
            placeholderTextColor={colors.muted}
            style={styles.nameInput}
            maxLength={40}
            accessibilityLabel={t('workout.name')}
          />
          <Text style={styles.muted}>
            {day(session.date, today)} · {finishedInfo}
          </Text>
          <View style={styles.stats}>
            <Stat value={summary.exercises} label={t('workout.exercises', { n: summary.exercises })} />
            <Stat value={summary.sets} label={t('workout.sets', { n: summary.sets })} />
            <Stat value={int(summary.volumeKg)} label={t('workout.volumeKg')} />
          </View>
        </View>

        {blocks.length === 0 ? (
          <StateView
            kind="empty"
            compact
            message={t('workout.addFirst')}
          />
        ) : null}

        {blocks.map((b) => {
          const info = exerciseInfo(b.exerciseId);
          if (!info) return null;
          return (
            <ExerciseCard
              key={b.exerciseId}
              name={info.name}
              muscleGroup={info.muscleGroup}
              sets={b.sets}
              lastTime={previous.lastTime.get(b.exerciseId)}
              previousReady={!previous.isPending && !routines.isPending}
              target={targets.get(b.exerciseId)}
              onOpenHistory={() => router.push({ pathname: '/exercise-history', params: { id: b.exerciseId } })}
              prSetIds={prIds}
              today={today}
              onAddSet={(reps, weightKg) =>
                addSet.mutateAsync(
                  { sessionId: session.id, exerciseId: b.exerciseId, reps, weightKg },
                  {
                    onSuccess: () => {
                      removePending(session.id, b.exerciseId);
                      if (!session.completed && info.muscleGroup !== 'cardio') startRest(restSec);
                    },
                  },
                )
              }
              onDeleteSet={(setId) => deleteSet.mutate(setId)}
              onRemove={
                b.sets.length === 0
                  ? () => {
                      removePending(session.id, b.exerciseId);
                      if (targets.has(b.exerciseId)) skip(session.id, b.exerciseId);
                    }
                  : undefined
              }
            />
          );
        })}

        <Pressable
          onPress={() => router.push({ pathname: '/exercise-picker', params: { sessionId: session.id } })}
          style={({ pressed }) => [styles.addExercise, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
          <Text style={styles.addExerciseText}>{t('nav.exercisePicker')}</Text>
        </Pressable>

        {!session.completed ? (
          <Pressable
            onPress={onFinish}
            disabled={finish.isPending}
            style={({ pressed }) => [styles.finish, (pressed || finish.isPending) && styles.pressed]}
            accessibilityRole="button"
          >
            <Ionicons name="checkmark-done" size={20} color={colors.onPrimary} />
            <Text style={styles.finishText}>{t('workout.finish')}</Text>
          </Pressable>
        ) : !routine && sets.length > 0 ? (
          <Button variant="secondary" icon="bookmark-outline" label={t('routine.saveFrom')} onPress={saveAsRoutine} />
        ) : null}

        <Pressable onPress={onDelete} style={styles.delete} accessibilityRole="button">
          <Text style={styles.deleteText}>{t('workout.delete')}</Text>
        </Pressable>
      </ScrollView>
      {!session.completed ? <RestBar /> : null}
      </KeyboardAvoidingView>
      {result ? (
        <WorkoutDoneModal
          result={result}
          onClose={() => {
            setResult(undefined);
            router.back();
          }}
        />
      ) : null}
    </>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(16) },
  headerCard: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(2),
  },
  nameInput: { color: colors.text, fontSize: 22, fontWeight: '700', paddingVertical: spacing(1) },
  muted: { color: colors.muted, fontSize: 13 },
  stats: { flexDirection: 'row', marginTop: spacing(2) },
  stat: { flex: 1 },
  statValue: { color: colors.text, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  statLabel: { color: colors.muted, fontSize: 12 },
  addExercise: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing(2),
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    borderRadius: radius,
    paddingVertical: spacing(4),
  },
  addExerciseText: { color: colors.primary, fontWeight: '600', fontSize: 16 },
  finish: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing(2),
    backgroundColor: colors.primary,
    borderRadius: radius,
    paddingVertical: spacing(4),
  },
  finishText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
  pressed: { opacity: 0.7 },
  delete: { alignItems: 'center', paddingVertical: spacing(2) },
  deleteText: { color: colors.danger, fontWeight: '600' },
}));
