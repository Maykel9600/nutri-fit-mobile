import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { toDateKey } from '@/domain/diary/dates';
import { weekStart, type WeeklySummary } from '@/domain/summary/weekly';
import { fiberSummary, suggestMeal, sumNutrients } from '@/domain/diary/diary';
import { canFast, fastProgress, formatDuration } from '@/domain/fasting/fasting';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import { DailyTotalsCard } from '@/features/diary/DailyTotalsCard';
import { useDiaryDay } from '@/features/diary/diaryQueries';
import { useActiveFast } from '@/features/fasting/fastingQueries';
import { useHabitsData } from '@/features/habits/habitQueries';
import { useWeightTrend } from '@/features/progress/progressQueries';
import { signed } from '@/features/progress/signed';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { sessionDisplayName } from '@/features/workouts/sessionName';
import { useWeeklySummary } from '@/features/summary/summaryQueries';
import { useActiveWorkout, useWorkoutHistory } from '@/features/workouts/workoutQueries';
import type { I18n } from '@/i18n/i18n';
import { useI18n } from '@/i18n/useI18n';
import { useNow } from '@/lib/useNow';
import { Button } from '@/ui/components/Button';
import { Touchable } from '@/ui/components/Touchable';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

/** Progreso del día (nutrición, hábitos y entreno) y acceso al resumen semanal. */
export default function TodayTab() {
  const styles = useStyles();
  const { colors } = useTheme();
  const i18n = useI18n();
  const { t, int } = i18n;
  const date = toDateKey(new Date());
  const day = useDiaryDay(date);
  const profile = useProfileStore((s) => s.profile);
  const targets = useMemo(() => (profile ? buildNutritionPlan(profile).targets : undefined), [profile]);
  const totals = useMemo(() => sumNutrients(day.data ?? []), [day.data]);
  const meal = suggestMeal(new Date().getHours());
  const habits = useHabitsData();
  const { streak, today: habitsToday } = habits.stats;
  const weekly = useWeeklySummary(weekStart(date));
  const active = useActiveWorkout();
  const history = useWorkoutHistory();
  const todayWorkout = history.data?.find((w) => w.date === date && w.completed);
  const workoutTitle = active.data
    ? t('workout.inProgress')
    : todayWorkout
      ? t('today.workoutDone', { name: sessionDisplayName(todayWorkout, t) })
      : t('today.noWorkout');
  const workoutSubtitle = active.data
    ? t('today.tapToContinue')
    : todayWorkout
      ? `${t('workout.nSets', { n: todayWorkout.sets })} · ${int(todayWorkout.volumeKg)} kg`
      : t('today.startWorkout');

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title} accessibilityRole="header">
          {t('nav.today')}
        </Text>
        <DailyTotalsCard totals={totals} targets={targets} fiber={fiberSummary(day.data ?? [])} ring />
        <Button
          icon="add"
          label={t('diary.addTo', { meal: t(`meal.${meal}`).toLowerCase() })}
          onPress={() => router.push({ pathname: '/food-search', params: { meal, date } })}
        />
        <Touchable onPress={() => router.push('/diet')} style={styles.card} accessibilityRole="button">
          <Ionicons name="restaurant-outline" size={26} color={colors.primary} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>{t('nav.diet')}</Text>
            <Text style={styles.muted}>{t('today.diet')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Touchable>
        <Touchable
          onPress={() => router.navigate('/habits')}
          style={styles.card}
          accessibilityRole="button"
          accessibilityLabel={t('today.a11y.habits', { done: habitsToday.done, total: habitsToday.total, streak })}
        >
          <Ionicons name="flame" size={28} color={streak > 0 ? colors.warning : colors.border} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>
              {t('today.habits', { done: habitsToday.done, total: habitsToday.total })}
              {habitsToday.completed ? ` · ${t('habits.dayDone')}` : ''}
            </Text>
            <Text style={styles.muted}>{t('today.streak', { n: streak })}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Touchable>
        <WeightCard />
        {profile && canFast(profile.age) ? <FastingCard /> : null}
        <Touchable
          onPress={() => router.push('/supplements')}
          style={styles.card}
          accessibilityRole="button"
        >
          <Ionicons name="flask-outline" size={26} color={colors.protein} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>{t('nav.supplements')}</Text>
            <Text style={styles.muted}>{t('today.supplements')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Touchable>
        <Touchable
          onPress={() =>
            active.data
              ? router.push({ pathname: '/workout/[id]', params: { id: active.data.id } })
              : router.navigate('/train')
          }
          style={styles.card}
          accessibilityRole="button"
        >
          <Ionicons
            name={todayWorkout ? 'checkmark-circle' : 'barbell-outline'}
            size={26}
            color={todayWorkout || active.data ? colors.primary : colors.muted}
          />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>{workoutTitle}</Text>
            <Text style={styles.muted}>{workoutSubtitle}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Touchable>
        <Touchable
          onPress={() => router.push('/weekly')}
          style={styles.card}
          accessibilityRole="button"
        >
          <Ionicons name="stats-chart-outline" size={26} color={colors.primary} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>{t('nav.weekly')}</Text>
            <Text style={styles.muted}>{weeklyLine(i18n, weekly.week, weekly.previous)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Touchable>
      </ScrollView>
    </SafeAreaView>
  );
}

function WeightCard() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, num, dayShort } = useI18n();
  const { points, current, rate, today } = useWeightTrend();
  const last = points.at(-1);
  return (
    <Touchable onPress={() => router.push('/progress')} style={styles.card} accessibilityRole="button">
      <Ionicons name="scale-outline" size={26} color={colors.primary} />
      <View style={styles.flex}>
        <Text style={styles.cardTitle}>{current === undefined ? t('nav.progress') : t('today.weight', { kg: num(current) })}</Text>
        <Text style={styles.muted}>
          {!last
            ? t('today.weightStart')
            : rate === undefined
              ? t('today.weightLast', { day: dayShort(last.date, today).toLowerCase() })
              : t('today.weightRate', { rate: signed(rate, num) })}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Touchable>
  );
}

function FastingCard() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const now = useNow(30_000);
  const fast = useActiveFast().data;
  return (
    <Touchable onPress={() => router.push('/fasting')} style={styles.card} accessibilityRole="button">
      <Ionicons name="timer-outline" size={26} color={fast ? colors.primary : colors.muted} />
      <View style={styles.flex}>
        <Text style={styles.cardTitle}>
          {fast ? t('today.fasting', { time: formatDuration(fastProgress(fast, now).minutes) }) : t('nav.fasting')}
        </Text>
        <Text style={styles.muted}>{fast ? t('today.fastingGoal', { n: fast.targetHours }) : t('today.fastingIdle')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.muted} />
    </Touchable>
  );
}

const useStyles = createStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(10) },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
  },
  flex: { flex: 1, gap: 2 },
  cardTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  muted: { color: colors.muted, fontSize: 13 },
}));

/**
 * Línea de la tarjeta semanal. Si la semana acaba de empezar (sin días cerrados ni entrenos),
 * resume la anterior en vez de mostrar ceros.
 */
function weeklyLine({ t }: I18n, week?: WeeklySummary, previous?: WeeklySummary): string {
  if (!week) return t('today.week');
  const fresh = week.loggedDays === 0 && week.workouts === 0 && week.elapsedDays === 0;
  const w = fresh && previous && (previous.loggedDays > 0 || previous.workouts > 0) ? previous : week;
  const parts = [
    w.loggedDays ? t('today.avgKcal', { kcal: w.avgKcal }) : t('summary.noMeals'),
    t('workout.nWorkouts', { n: w.workouts }),
  ];
  if (w.elapsedDays > 0) parts.push(t('today.habitDays', { n: w.habitDays, total: w.elapsedDays }));
  const line = parts.join(' · ');
  return w === previous ? t('today.lastWeek', { line }) : line;
}
