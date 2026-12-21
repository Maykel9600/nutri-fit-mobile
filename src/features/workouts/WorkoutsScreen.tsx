import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { SessionListItem } from '@/data/repositories/workoutRepository';
import { formatDayLabel, toDateKey } from '@/domain/diary/dates';
import { weekStart } from '@/domain/summary/weekly';
import { durationMinutes } from '@/domain/workouts/workouts';
import { StateView } from '@/ui/components/StateView';
import { capitalizeFirst } from '@/lib/text';
import { colors, radius, spacing } from '@/ui/theme';

import { sessionDisplayName } from './sessionName';
import { useActiveWorkout, useStartWorkout, useWorkoutHistory } from './workoutQueries';

const fmt = (n: number) => n.toLocaleString('es-ES');

export function WorkoutsScreen() {
  const today = toDateKey(new Date());
  const history = useWorkoutHistory();
  const active = useActiveWorkout();
  const start = useStartWorkout();

  const sessions = useMemo(() => history.data ?? [], [history.data]);
  const lastCompleted = sessions.find((s) => s.completed && s.sets > 0);
  const week = useMemo(() => {
    const from = weekStart(today);
    const done = sessions.filter((s) => s.completed && s.date >= from && s.date <= today);
    return { count: done.length, sets: done.reduce((a, s) => a + s.sets, 0) };
  }, [sessions, today]);

  const startWorkout = (copyFromId?: string) =>
    start.mutate(
      { date: today, copyFromId },
      {
        onSuccess: (id) => router.push({ pathname: '/workout/[id]', params: { id } }),
        onError: () => Alert.alert('No se pudo empezar el entreno', 'Inténtalo de nuevo.'),
      },
    );

  if (history.isPending || active.isPending) return <StateView kind="loading" />;
  if (history.isError || active.isError) {
    return (
      <StateView
        kind="error"
        message="No se pudo cargar el historial."
        onRetry={() => {
          void history.refetch();
          void active.refetch();
        }}
      />
    );
  }

  const header = (
    <View style={styles.header}>
      <Text style={styles.title} accessibilityRole="header">
        Entreno
      </Text>

      {active.data ? (
        <Pressable
          onPress={() => router.push({ pathname: '/workout/[id]', params: { id: active.data!.id } })}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="play" size={18} color={colors.bg} />
          <Text style={styles.primaryText}>Continuar entreno en curso</Text>
        </Pressable>
      ) : (
        <View style={styles.actions}>
          <Pressable
            onPress={() => startWorkout()}
            disabled={start.isPending}
            style={({ pressed }) => [styles.primary, styles.flex, (pressed || start.isPending) && styles.pressed]}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={20} color={colors.bg} />
            <Text style={styles.primaryText}>Empezar entreno</Text>
          </Pressable>
          {lastCompleted ? (
            <Pressable
              onPress={() => startWorkout(lastCompleted.id)}
              disabled={start.isPending}
              style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`Repetir ${sessionDisplayName(lastCompleted)}`}
              accessibilityHint="Copia las series del último entreno como punto de partida"
            >
              <Ionicons name="repeat" size={18} color={colors.primary} />
              <Text style={styles.secondaryText}>Repetir último</Text>
            </Pressable>
          ) : null}
        </View>
      )}

      <View style={styles.weekCard}>
        <Text style={styles.weekValue}>{week.count}</Text>
        <Text style={styles.muted}>
          {week.count === 1 ? 'entreno' : 'entrenos'} esta semana · {fmt(week.sets)} series
        </Text>
      </View>

      {sessions.length > 0 ? <Text style={styles.section}>Historial</Text> : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <FlatList
        data={sessions}
        keyExtractor={(s) => s.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListEmptyComponent={
          <StateView
            kind="empty"
            compact
            message="Aún no has registrado entrenos. Empieza uno y añade ejercicios y series sobre la marcha."
          />
        }
        renderItem={({ item }) => <SessionRow item={item} today={today} />}
      />
    </SafeAreaView>
  );
}

function SessionRow({ item, today }: { item: SessionListItem; today: string }) {
  const minutes = durationMinutes(item.startedAt, item.finishedAt);
  const parts = [
    `${item.exercises} ${item.exercises === 1 ? 'ejercicio' : 'ejercicios'}`,
    `${item.sets} series`,
    item.volumeKg > 0 ? `${fmt(item.volumeKg)} kg` : undefined,
    minutes ? `${minutes} min` : undefined,
  ].filter(Boolean);

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/workout/[id]', params: { id: item.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <View style={styles.flex}>
        <Text style={styles.rowDate}>{capitalizeFirst(formatDayLabel(item.date, today))}</Text>
        <Text style={styles.rowTitle}>{sessionDisplayName(item)}</Text>
        <Text style={styles.muted}>{parts.join(' · ')}</Text>
      </View>
      {item.completed ? (
        <Ionicons name="checkmark-circle" size={24} color={colors.primary} accessibilityLabel="Completado" />
      ) : (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>En curso</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), paddingBottom: spacing(12) },
  header: { gap: spacing(4), marginBottom: spacing(3) },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: spacing(3) },
  flex: { flex: 1 },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing(2),
    backgroundColor: colors.primary,
    borderRadius: radius,
    paddingVertical: spacing(4),
    paddingHorizontal: spacing(4),
  },
  primaryText: { color: colors.bg, fontWeight: '700', fontSize: 16 },
  secondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(2),
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius,
    paddingHorizontal: spacing(4),
  },
  secondaryText: { color: colors.primary, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  weekCard: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing(2),
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
  },
  weekValue: { color: colors.text, fontSize: 28, fontWeight: '700' },
  section: { color: colors.text, fontSize: 18, fontWeight: '600' },
  separator: { height: spacing(3) },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
  },
  rowDate: { color: colors.muted, fontSize: 12 },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: '600', marginVertical: 2 },
  muted: { color: colors.muted, fontSize: 13 },
  badge: {
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1),
  },
  badgeText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
});
