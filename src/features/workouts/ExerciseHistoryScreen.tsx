import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { toDateKey } from '@/domain/diary/dates';
import { exerciseHistory } from '@/domain/workouts/routines';
import { useI18n } from '@/i18n/useI18n';
import { Notice } from '@/ui/components/Notice';
import { StateView } from '@/ui/components/StateView';
import { TrendChart } from '@/ui/components/TrendChart';
import { createStyles, radius, spacing } from '@/ui/theme';

import { formatSetsCompact } from './formatSets';
import { useExerciseSets, useExercises } from './workoutQueries';

/** Evolución de un ejercicio (`?id`): 1RM estimado, o repeticiones y minutos si no hay peso. */
export function ExerciseHistoryScreen() {
  const styles = useStyles();
  const i18n = useI18n();
  const { t, num, day, dayShort, exerciseName } = i18n;
  const { id } = useLocalSearchParams<{ id: string }>();
  const exercise = useExercises().data?.find((e) => e.id === id);
  const sets = useExerciseSets(id);
  const history = useMemo(() => exerciseHistory(sets.data ?? []), [sets.data]);
  const [selected, setSelected] = useState<string>();
  const today = toDateKey(new Date());
  const name = exercise ? exerciseName(exercise.id, exercise.name) : t('nav.exerciseHistory');

  const title = <Stack.Screen options={{ title: name }} />;
  if (sets.isPending) return <>{title}<StateView kind="loading" /></>;
  if (sets.isError) return <>{title}<StateView kind="error" message={t('workout.error.history')} onRetry={() => void sets.refetch()} /></>;
  if (history.length === 0) return <>{title}<StateView kind="empty" message={t('history.empty')} /></>;

  const cardio = exercise?.muscleGroup === 'cardio';
  const weighted = history.some((h) => h.best1RM > 0);
  const metric = weighted ? 'best1RM' : 'maxReps';
  const unit = weighted ? 'kg' : cardio ? 'min' : 'reps';
  const metricLabel = t(weighted ? 'history.best1RM' : cardio ? 'history.maxMinutes' : 'history.maxReps');
  // Dos sesiones el mismo día son un solo punto: el mejor.
  const byDate = new Map<string, number>();
  for (const h of history) if (h[metric] > 0) byDate.set(h.date, Math.max(byDate.get(h.date) ?? 0, h[metric]));
  const points = [...byDate].map(([date, value]) => ({ date, value }));
  const point = points.find((p) => p.date === selected) ?? points.at(-1)!;
  const best = (key: 'best1RM' | 'maxWeightKg' | 'maxReps') => Math.max(...history.map((h) => h[key]));

  const tiles = weighted
    ? [
        { label: t('history.best1RM'), value: `${num(best('best1RM'))} kg` },
        { label: t('history.maxWeight'), value: `${num(best('maxWeightKg'), 2)} kg` },
      ]
    : [{ label: metricLabel, value: num(best('maxReps')) }];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {title}
      <View style={styles.tiles}>
        {[...tiles, { label: t('history.sessions'), value: num(history.length) }].map((x) => (
          <View key={x.label} style={styles.tile} accessible>
            <Text style={styles.muted}>{x.label}</Text>
            <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
              {x.value}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {metricLabel} ({unit})
        </Text>
        <TrendChart
          points={points}
          selected={point.date}
          onSelect={setSelected}
          format={(v) => num(v)}
          formatDate={(d) => dayShort(d, today)}
          accessibilityLabel={t('progress.a11y.chart', {
            from: dayShort(points[0].date, today),
            to: dayShort(points.at(-1)!.date, today),
            n: `${num(points.at(-1)!.value)} ${unit}`,
          })}
        />
        <Text style={styles.text} accessibilityLiveRegion="polite">
          {day(point.date, today)}: {num(point.value)} {unit}
        </Text>
        {weighted ? <Notice text={t('history.note')} /> : null}
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('workout.history')}</Text>
        {[...history].reverse().map((h) => (
          <View key={h.sessionId} style={styles.row}>
            <Text style={styles.muted}>{day(h.date, today)}</Text>
            <Text style={styles.text}>{cardio ? h.sets.map((s) => `${s.reps} min`).join(', ') : formatSetsCompact(h.sets, i18n)}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(12) },
  tiles: { flexDirection: 'row', gap: spacing(3) },
  tile: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3),
    gap: 2,
    justifyContent: 'space-between',
  },
  tileValue: { color: colors.text, fontSize: 20, fontWeight: '700' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  text: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 13 },
  row: { gap: 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing(2) },
}));
