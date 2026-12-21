import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { SetWithExercise, WorkoutSession } from '@/domain/workouts/workouts';
import { formatDayLabel, toDateKey } from '@/domain/diary/dates';
import {
  groupByExercise,
  personalRecordSetIds,
  sessionTitleFromGroups,
  summarizeSession,
} from '@/domain/workouts/workouts';
import { StateView } from '@/ui/components/StateView';
import { colors, radius, spacing } from '@/ui/theme';

import { ExerciseCard } from './ExerciseCard';
import { usePendingExercises, useWorkoutDraft } from './useWorkoutDraft';
import {
  useAddSet,
  useDeleteSet,
  useDeleteWorkout,
  useExercises,
  useFinishWorkout,
  usePreviousPerformance,
  useRenameWorkout,
  useWorkoutSession,
} from './workoutQueries';

const fmt = (n: number) => n.toLocaleString('es-ES');

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Cargador: la sesión llega de SQLite y el formulario se monta con sus datos ya disponibles. */
export function WorkoutSessionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useWorkoutSession(id);

  if (query.isPending) return <StateView kind="loading" />;
  if (query.isError) return <StateView kind="error" message="No se pudo cargar el entreno." onRetry={query.refetch} />;
  if (!query.data) return <StateView kind="empty" message="Este entreno ya no existe." />;
  return <SessionEditor session={query.data.session} sets={query.data.sets} />;
}

function SessionEditor({ session, sets }: { session: WorkoutSession; sets: SetWithExercise[] }) {
  const today = toDateKey(new Date());
  const [name, setName] = useState(session.name);
  const pendingIds = usePendingExercises(session.id);
  const { remove: removePending, clear: clearDraft } = useWorkoutDraft();
  const exercises = useExercises();

  const addSet = useAddSet();
  const deleteSet = useDeleteSet();
  const rename = useRenameWorkout();
  const finish = useFinishWorkout();
  const remove = useDeleteWorkout();

  // Bloques con series + ejercicios añadidos que aún no tienen ninguna.
  const blocks = useMemo(() => {
    const withSets = groupByExercise(sets);
    const known = new Set(withSets.map((b) => b.exerciseId));
    const pending = pendingIds.filter((pid) => !known.has(pid)).map((pid) => ({ exerciseId: pid, sets: [] }));
    return [...withSets, ...pending];
  }, [sets, pendingIds]);

  const exerciseIds = useMemo(() => blocks.map((b) => b.exerciseId), [blocks]);
  const previous = usePreviousPerformance(session.id, exerciseIds);
  const prIds = useMemo(() => personalRecordSetIds(sets, previous.records), [sets, previous.records]);
  const summary = summarizeSession(sets);
  const derivedName = sessionTitleFromGroups(sets.map((s) => s.muscleGroup)) ?? 'Entreno';

  const exerciseInfo = (exerciseId: string) => {
    const fromSet = sets.find((s) => s.exerciseId === exerciseId);
    if (fromSet) return { name: fromSet.exerciseName, muscleGroup: fromSet.muscleGroup };
    const ex = exercises.data?.find((e) => e.id === exerciseId);
    return ex ? { name: ex.name, muscleGroup: ex.muscleGroup } : undefined;
  };

  const commitName = () => {
    const trimmed = name.trim();
    if (trimmed !== session.name) rename.mutate({ id: session.id, name: trimmed });
  };

  const onFinish = () => {
    if (sets.length === 0) {
      Alert.alert('Entreno vacío', 'Añade al menos una serie antes de terminar, o elimina el entreno.');
      return;
    }
    const finalName = name.trim() || derivedName;
    finish.mutate(
      { id: session.id, date: session.date, name: finalName },
      {
        onSuccess: () => {
          clearDraft(session.id);
          const prs = prIds.size > 0 ? `\n🏆 ${prIds.size} ${prIds.size === 1 ? 'récord personal' : 'récords personales'}` : '';
          Alert.alert(
            '¡Entreno completado!',
            `${summary.exercises} ${summary.exercises === 1 ? 'ejercicio' : 'ejercicios'} · ${summary.sets} series · ${fmt(summary.volumeKg)} kg${prs}\n\nHábito «Entreno completado» marcado.`,
          );
          router.back();
        },
        onError: () => Alert.alert('No se pudo guardar', 'Inténtalo de nuevo.'),
      },
    );
  };

  const onDelete = () =>
    Alert.alert('¿Eliminar entreno?', 'Se borrarán todas sus series. No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () =>
          remove.mutate(session.id, {
            onSuccess: () => {
              clearDraft(session.id);
              router.back();
            },
          }),
      },
    ]);

  const finishedInfo = session.completed
    ? `Completado${session.finishedAt ? ` a las ${timeOf(session.finishedAt)}` : ''}`
    : `En curso desde las ${timeOf(session.startedAt)}`;

  return (
    <>
      <Stack.Screen options={{ title: session.completed ? 'Entreno' : 'Entreno en curso' }} />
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
            accessibilityLabel="Nombre del entreno"
          />
          <Text style={styles.muted}>
            {formatDayLabel(session.date, today)} · {finishedInfo}
          </Text>
          <View style={styles.stats}>
            <Stat value={summary.exercises} label="ejercicios" />
            <Stat value={summary.sets} label="series" />
            <Stat value={fmt(summary.volumeKg)} label="kg volumen" />
          </View>
        </View>

        {blocks.length === 0 ? (
          <StateView
            kind="empty"
            compact
            message="Añade tu primer ejercicio. Verás lo que hiciste la última vez y se precargará el peso."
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
              previousReady={!previous.isPending}
              prSetIds={prIds}
              today={today}
              onAddSet={(reps, weightKg) =>
                addSet.mutateAsync(
                  { sessionId: session.id, exerciseId: b.exerciseId, reps, weightKg },
                  { onSuccess: () => removePending(session.id, b.exerciseId) },
                )
              }
              onDeleteSet={(setId) => deleteSet.mutate(setId)}
              onRemove={b.sets.length === 0 ? () => removePending(session.id, b.exerciseId) : undefined}
            />
          );
        })}

        <Pressable
          onPress={() => router.push({ pathname: '/exercise-picker', params: { sessionId: session.id } })}
          style={({ pressed }) => [styles.addExercise, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
          <Text style={styles.addExerciseText}>Añadir ejercicio</Text>
        </Pressable>

        {!session.completed ? (
          <Pressable
            onPress={onFinish}
            disabled={finish.isPending}
            style={({ pressed }) => [styles.finish, (pressed || finish.isPending) && styles.pressed]}
            accessibilityRole="button"
          >
            <Ionicons name="checkmark-done" size={20} color={colors.bg} />
            <Text style={styles.finishText}>Terminar entreno</Text>
          </Pressable>
        ) : null}

        <Pressable onPress={onDelete} style={styles.delete} accessibilityRole="button">
          <Text style={styles.deleteText}>Eliminar entreno</Text>
        </Pressable>
      </ScrollView>
    </>
  );
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
  finishText: { color: colors.bg, fontWeight: '700', fontSize: 16 },
  pressed: { opacity: 0.7 },
  delete: { alignItems: 'center', paddingVertical: spacing(2) },
  deleteText: { color: colors.danger, fontWeight: '600' },
});
