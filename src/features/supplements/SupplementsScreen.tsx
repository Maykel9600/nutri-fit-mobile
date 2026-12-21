import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { habitStreak, isHabitDone } from '@/domain/habits/habits';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import { getSupplementGuide } from '@/domain/supplements/supplements';
import { useHabitsData, useSetHabitValue } from '@/features/habits/habitQueries';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { useI18n } from '@/i18n/useI18n';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { SupplementGuideCard } from './SupplementGuideCard';

/** Guía personalizada + registro rápido de hoy (creatina y agua) conectado con los hábitos. */
export function SupplementsScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const profile = useProfileStore((s) => s.profile);
  const guide = useMemo(() => (profile ? getSupplementGuide(profile, buildNutritionPlan(profile)) : null), [profile]);
  const habits = useHabitsData();
  const setValue = useSetHabitValue();

  if (!profile || !guide) {
    return <StateView kind="empty" message={t('supp.noProfile')} />;
  }

  const values = habits.byDate[habits.today] ?? {};
  const creatine = habits.habits.find((h) => h.id === 'creatine');
  const water = habits.habits.find((h) => h.id === 'water');
  const showCreatine = creatine && guide.items.some((i) => i.id === 'creatine');

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {showCreatine || water ? (
        <View style={styles.card}>
          <Text style={styles.title}>{t('nav.today')}</Text>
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
                <Text style={styles.label}>{t('supp.tookCreatine')}</Text>
                <Text style={styles.muted}>
                  {habitStreak(creatine, habits.byDate, habits.today) > 0
                    ? t('supp.streak', { n: habitStreak(creatine, habits.byDate, habits.today) })
                    : t('supp.markDaily')}
                </Text>
              </View>
            </Pressable>
          ) : null}
          {water ? (
            <Pressable onPress={() => router.navigate('/habits')} style={styles.row} accessibilityRole="link">
              <Ionicons name="water-outline" size={28} color={colors.protein} />
              <View style={styles.flex}>
                <Text style={styles.label}>
                  {t('supp.water', { n: values[water.id] ?? 0, target: water.dailyTarget ?? 0 })}
                </Text>
                <Text style={styles.muted}>{t('supp.waterHint')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <SupplementGuideCard guide={guide} title={t('supp.yourGuide')} />

      <Text style={styles.footer}>
        {t('supp.footer', { kg: profile.weightKg })}
      </Text>
    </ScrollView>
  );
}

const useStyles = createStyles((colors) => ({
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
}));
