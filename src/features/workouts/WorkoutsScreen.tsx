import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { SessionListItem } from '@/data/repositories/workoutRepository';
import { toDateKey } from '@/domain/diary/dates';
import { weekStart } from '@/domain/summary/weekly';
import { durationMinutes } from '@/domain/workouts/workouts';
import { useI18n } from '@/i18n/useI18n';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { MuscleVolumeCard } from './MuscleVolumeCard';
import { RoutinesSection } from './RoutinesSection';
import { sessionDisplayName } from './sessionName';
import { useActiveWorkout, useStartWorkout, useWorkoutHistory } from './workoutQueries';

export function WorkoutsScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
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
        onError: () => Alert.alert(t('workout.error.start'), t('common.tryAgain')),
      },
    );

  if (history.isPending || active.isPending) return <StateView kind="loading" />;
  if (history.isError || active.isError) {
    return (
      <StateView
        kind="error"
        message={t('workout.error.history')}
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
        {t('nav.workout')}
      </Text>

      {active.data ? (
        <Pressable
          onPress={() => router.push({ pathname: '/workout/[id]', params: { id: active.data!.id } })}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="play" size={18} color={colors.onPrimary} />
          <Text style={styles.primaryText}>{t('workout.continue')}</Text>
        </Pressable>
      ) : (
        <View style={styles.actions}>
          <Pressable
            onPress={() => startWorkout()}
            disabled={start.isPending}
            style={({ pressed }) => [styles.primary, styles.flex, (pressed || start.isPending) && styles.pressed]}
            accessibilityRole="button"
          >
            <Ionicons name="add" size={20} color={colors.onPrimary} />
            <Text style={styles.primaryText}>{t('workout.start')}</Text>
          </Pressable>
          {lastCompleted ? (
            <Pressable
              onPress={() => startWorkout(lastCompleted.id)}
              disabled={start.isPending}
              style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={t('workout.repeatName', { name: sessionDisplayName(lastCompleted, t) })}
              accessibilityHint={t('workout.repeatHint')}
            >
              <Ionicons name="repeat" size={18} color={colors.primary} />
              <Text style={styles.secondaryText}>{t('workout.repeatLast')}</Text>
            </Pressable>
          ) : null}
        </View>
      )}

      <RoutinesSection busy={!!active.data} />

      <View style={styles.weekCard}>
        <Text style={styles.weekValue}>{week.count}</Text>
        <Text style={styles.muted}>
          {t('workout.weekLine', { n: week.count, sets: week.sets })}
        </Text>
      </View>

      <MuscleVolumeCard from={weekStart(today)} to={today} />

      {sessions.length > 0 ? <Text style={styles.section}>{t('workout.history')}</Text> : null}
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
            message={t('workout.noHistory')}
          />
        }
        renderItem={({ item }) => <SessionRow item={item} today={today} />}
      />
    </SafeAreaView>
  );
}

function SessionRow({ item, today }: { item: SessionListItem; today: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, int, day } = useI18n();
  const minutes = durationMinutes(item.startedAt, item.finishedAt);
  const parts = [
    t('workout.nExercises', { n: item.exercises }),
    t('workout.nSets', { n: item.sets }),
    item.volumeKg > 0 ? `${int(item.volumeKg)} kg` : undefined,
    minutes ? `${minutes} min` : undefined,
  ].filter(Boolean);

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/workout/[id]', params: { id: item.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <View style={styles.flex}>
        <Text style={styles.rowDate}>{day(item.date, today)}</Text>
        <Text style={styles.rowTitle}>{sessionDisplayName(item, t)}</Text>
        <Text style={styles.muted}>{parts.join(' · ')}</Text>
      </View>
      {item.completed ? (
        <Ionicons name="checkmark-circle" size={24} color={colors.primary} accessibilityLabel={t('workout.completed')} />
      ) : (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{t('workout.ongoing')}</Text>
        </View>
      )}
    </Pressable>
  );
}

const useStyles = createStyles((colors) => ({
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
  primaryText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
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
}));
