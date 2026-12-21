import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { addDays, formatDayLabel, toDateKey } from '@/domain/diary/dates';
import { groupByMeal, type MealGroup, sumNutrients } from '@/domain/diary/diary';
import { mealLabel, type MealEntry } from '@/domain/diary/types';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { StateView } from '@/ui/components/StateView';
import { capitalizeFirst } from '@/lib/text';
import { colors, radius, spacing } from '@/ui/theme';

import { DailyTotalsCard } from './DailyTotalsCard';
import { useDiaryDay } from './diaryQueries';

const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

export function DiaryScreen() {
  const today = toDateKey(new Date());
  const [date, setDate] = useState(today);
  const day = useDiaryDay(date);
  const profile = useProfileStore((s) => s.profile);
  const targets = useMemo(() => (profile ? buildNutritionPlan(profile).targets : undefined), [profile]);

  const groups = useMemo(() => groupByMeal(day.data ?? []), [day.data]);
  const totals = useMemo(() => sumNutrients(day.data ?? []), [day.data]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.dayNav}>
        <Pressable
          onPress={() => setDate((d) => addDays(d, -1))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Día anterior"
        >
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Pressable
          onPress={() => setDate(today)}
          disabled={date === today}
          accessibilityRole="button"
          accessibilityHint={date === today ? undefined : 'Vuelve a hoy'}
          style={styles.dayLabelBox}
        >
          <Text style={styles.dayLabel} accessibilityRole="header">
            {capitalizeFirst(formatDayLabel(date, today))}
          </Text>
          {date !== today ? <Text style={styles.backToday}>Volver a hoy</Text> : null}
        </Pressable>
        <Pressable
          onPress={() => setDate((d) => addDays(d, 1))}
          disabled={date >= today}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Día siguiente"
          accessibilityState={{ disabled: date >= today }}
        >
          <Ionicons name="chevron-forward" size={26} color={date >= today ? colors.border : colors.text} />
        </Pressable>
      </View>

      {day.isPending ? (
        <StateView kind="loading" />
      ) : day.isError ? (
        <StateView kind="error" message="No se pudo leer el diario del dispositivo." onRetry={() => void day.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <DailyTotalsCard totals={totals} targets={targets} />
          {day.data.length === 0 ? (
            <Text style={styles.emptyHint}>
              {date === today
                ? 'Aún no has registrado nada hoy. Añade tu primera comida con el botón + de cada sección.'
                : 'No hay nada registrado este día.'}
            </Text>
          ) : null}
          {groups.map((g) => (
            <MealSection key={g.meal} group={g} date={date} />
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function MealSection({ group, date }: { group: MealGroup; date: string }) {
  const add = () => router.push({ pathname: '/food-search', params: { meal: group.meal, date } });
  const label = mealLabel(group.meal);

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{label}</Text>
        {group.entries.length > 0 ? <Text style={styles.sectionKcal}>{group.totals.kcal} kcal</Text> : null}
        <Pressable
          onPress={add}
          hitSlop={10}
          style={styles.addButton}
          accessibilityRole="button"
          accessibilityLabel={`Añadir alimento a ${label.toLowerCase()}`}
        >
          <Ionicons name="add" size={22} color={colors.bg} />
        </Pressable>
      </View>
      {group.entries.map((e) => (
        <EntryRow key={e.id} entry={e} />
      ))}
    </View>
  );
}

function EntryRow({ entry }: { entry: MealEntry }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/add-food', params: { entryId: entry.id } })}
      style={({ pressed }) => [styles.entry, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint="Editar cantidad o eliminar"
    >
      <View style={styles.entryInfo}>
        <Text style={styles.entryName} numberOfLines={1}>
          {entry.foodName}
        </Text>
        <Text style={styles.entryMeta}>
          {fmt(entry.grams)} g · P {fmt(entry.proteinG)} · C {fmt(entry.carbsG)} · G {fmt(entry.fatG)}
        </Text>
      </View>
      <Text style={styles.entryKcal}>{entry.kcal} kcal</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  dayNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
  },
  dayLabelBox: { alignItems: 'center', flex: 1 },
  dayLabel: { color: colors.text, fontSize: 22, fontWeight: '700' },
  backToday: { color: colors.primary, fontSize: 12 },
  content: { padding: spacing(4), paddingTop: 0, gap: spacing(4), paddingBottom: spacing(12) },
  emptyHint: { color: colors.muted, textAlign: 'center' },
  section: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', padding: spacing(3), paddingLeft: spacing(4), gap: spacing(3) },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700', flex: 1 },
  sectionKcal: { color: colors.muted, fontWeight: '600' },
  addButton: {
    backgroundColor: colors.primary,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(4),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pressed: { backgroundColor: colors.bg },
  entryInfo: { flex: 1, gap: 2 },
  entryName: { color: colors.text },
  entryMeta: { color: colors.muted, fontSize: 12 },
  entryKcal: { color: colors.text, fontWeight: '600' },
});
