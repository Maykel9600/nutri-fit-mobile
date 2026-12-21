import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { habitStreak, isHabitDone } from '@/domain/habits/habits';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import { getSupplementGuide } from '@/domain/supplements/supplements';
import { useHabitsData, useSetHabitValue } from '@/features/habits/habitQueries';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { StateView } from '@/ui/components/StateView';
import { colors, radius, spacing } from '@/ui/theme';

import { SupplementGuideCard } from './SupplementGuideCard';

const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

/** Guía personalizada + registro rápido de hoy (creatina y agua) conectado con los hábitos. */
export function SupplementsScreen() {
  const profile = useProfileStore((s) => s.profile);
  const guide = useMemo(() => (profile ? getSupplementGuide(profile, buildNutritionPlan(profile)) : null), [profile]);
  const habits = useHabitsData();
  const setValue = useSetHabitValue();

  if (!profile || !guide) {
    return <StateView kind="empty" message="Completa tu perfil para ver una pauta adaptada a tu peso y objetivo." />;
  }

  const values = habits.byDate[habits.today] ?? {};
  const creatine = habits.habits.find((h) => h.id === 'creatine');
  const water = habits.habits.find((h) => h.id === 'water');
  const showCreatine = creatine && guide.items.some((i) => i.id === 'creatine');

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {showCreatine || water ? (
        <View style={styles.card}>
          <Text style={styles.title}>Hoy</Text>
          {showCreatine ? (
            <Pressable
              onPress={() =>
                setValue.mutate({
                  date: habits.today,
                  habitId: creatine.id,
                  value: isHabitDone(creatine, values[creatine.id]) ? 0 : 1,
                })
              }
              style={styles.row}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isHabitDone(creatine, values[creatine.id]) }}
            >
              <Ionicons
                name={isHabitDone(creatine, values[creatine.id]) ? 'checkmark-circle' : 'ellipse-outline'}
                size={28}
                color={isHabitDone(creatine, values[creatine.id]) ? colors.primary : colors.muted}
              />
              <View style={styles.flex}>
                <Text style={styles.label}>He tomado la creatina</Text>
                <Text style={styles.muted}>
                  {habitStreak(creatine, habits.byDate, habits.today) > 0
                    ? `${habitStreak(creatine, habits.byDate, habits.today)} días seguidos: la constancia es lo que cuenta.`
                    : 'Marca cada día para no perder la constancia.'}
                </Text>
              </View>
            </Pressable>
          ) : null}
          {water ? (
            <Pressable onPress={() => router.navigate('/habits')} style={styles.row} accessibilityRole="link">
              <Ionicons name="water-outline" size={28} color={colors.protein} />
              <View style={styles.flex}>
                <Text style={styles.label}>
                  Agua: {fmt(values[water.id] ?? 0)} / {fmt(water.dailyTarget ?? 0)} ml
                </Text>
                <Text style={styles.muted}>Regístrala en Hábitos.</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <SupplementGuideCard guide={guide} title="Tu pauta orientativa" />

      <Text style={styles.footer}>
        Calculada con tu peso ({fmt(profile.weightKg)} kg), edad y objetivo. Cámbialos en Perfil y la pauta se actualiza
        sola.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(12) },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing(3) },
  flex: { flex: 1, gap: 2 },
  label: { color: colors.text, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13 },
  footer: { color: colors.muted, fontSize: 12, textAlign: 'center' },
});
