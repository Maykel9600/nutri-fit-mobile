import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { toDateKey } from '@/domain/diary/dates';
import { weekStart, type WeeklySummary } from '@/domain/summary/weekly';
import { suggestMeal, sumNutrients } from '@/domain/diary/diary';
import { mealLabel } from '@/domain/diary/types';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import { DailyTotalsCard } from '@/features/diary/DailyTotalsCard';
import { useDiaryDay } from '@/features/diary/diaryQueries';
import { useHabitsData } from '@/features/habits/habitQueries';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { sessionDisplayName } from '@/features/workouts/sessionName';
import { useWeeklySummary } from '@/features/summary/summaryQueries';
import { useActiveWorkout, useWorkoutHistory } from '@/features/workouts/workoutQueries';
import { colors, radius, spacing } from '@/ui/theme';

/** Progreso del día (nutrición, hábitos y entreno) y acceso al resumen semanal. */
export default function TodayTab() {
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
    ? 'Entreno en curso'
    : todayWorkout
      ? `Entreno hecho: ${sessionDisplayName(todayWorkout)}`
      : 'Sin entreno hoy';
  const workoutSubtitle = active.data
    ? 'Toca para continuar'
    : todayWorkout
      ? `${todayWorkout.sets} series · ${todayWorkout.volumeKg.toLocaleString('es-ES')} kg`
      : 'Empieza uno desde Entreno';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title} accessibilityRole="header">
          Hoy
        </Text>
        <DailyTotalsCard totals={totals} targets={targets} />
        <Pressable
          onPress={() => router.push({ pathname: '/food-search', params: { meal, date } })}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>Añadir a {mealLabel(meal).toLowerCase()}</Text>
        </Pressable>
        <Pressable
          onPress={() => router.navigate('/habits')}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={`Hábitos: ${habitsToday.done} de ${habitsToday.total} hechos. Racha de ${streak} días`}
        >
          <Ionicons name="flame" size={28} color={streak > 0 ? colors.warning : colors.border} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>
              {habitsToday.done}/{habitsToday.total} hábitos{habitsToday.completed ? ' · día cumplido ✓' : ''}
            </Text>
            <Text style={styles.muted}>Racha: {streak === 1 ? '1 día' : `${streak} días`}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
        <Pressable
          onPress={() => router.push('/supplements')}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="flask-outline" size={26} color={colors.protein} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Suplementación</Text>
            <Text style={styles.muted}>Tu pauta orientativa y la creatina de hoy</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
        <Pressable
          onPress={() =>
            active.data
              ? router.push({ pathname: '/workout/[id]', params: { id: active.data.id } })
              : router.navigate('/train')
          }
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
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
        </Pressable>
        <Pressable
          onPress={() => router.push('/weekly')}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="stats-chart-outline" size={26} color={colors.primary} />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Resumen semanal</Text>
            <Text style={styles.muted}>{weeklyLine(weekly.week, weekly.previous)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(10) },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  button: { backgroundColor: colors.primary, borderRadius: radius, paddingVertical: spacing(4), alignItems: 'center' },
  pressed: { opacity: 0.8 },
  buttonText: { color: colors.bg, fontWeight: '700', fontSize: 16 },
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
});

/**
 * Línea de la tarjeta semanal. Si la semana acaba de empezar (sin días cerrados ni entrenos),
 * resume la anterior en vez de mostrar ceros.
 */
function weeklyLine(week?: WeeklySummary, previous?: WeeklySummary): string {
  if (!week) return 'Tu semana de un vistazo';
  const fresh = week.loggedDays === 0 && week.workouts === 0 && week.elapsedDays === 0;
  const w = fresh && previous && (previous.loggedDays > 0 || previous.workouts > 0) ? previous : week;
  const parts = [
    w.loggedDays ? `media ${w.avgKcal.toLocaleString('es-ES')} kcal` : 'sin comidas',
    `${w.workouts} ${w.workouts === 1 ? 'entreno' : 'entrenos'}`,
  ];
  if (w.elapsedDays > 0) parts.push(`hábitos ${w.habitDays}/${w.elapsedDays} días`);
  return (w === previous ? 'Semana pasada: ' : '') + parts.join(' · ');
}
