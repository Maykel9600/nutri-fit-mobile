import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';

import { demoRepository } from '@/data/demo/demoRepository';
import { DEMO_DAYS } from '@/data/demo/demoGenerator';
import { toDateKey } from '@/domain/diary/dates';
import { personalizeHabits } from '@/domain/habits/habits';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { useI18n } from '@/i18n/useI18n';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

const DEMO_KEY = ['demo', 'present'] as const;

/** Carga/quita datos de ejemplo de las dos últimas semanas para enseñar la app. */
export function DemoDataCard() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const profile = useProfileStore((s) => s.profile);
  const present = useQuery({ queryKey: DEMO_KEY, queryFn: () => demoRepository.hasDemoData() });

  // Afecta a casi todas las tablas: se invalida toda la caché.
  const refreshAll = () => queryClient.invalidateQueries();

  const load = useMutation({
    mutationFn: () => {
      const water = personalizeHabits(
        [{ id: 'water', label: '', kind: 'quantity', dailyTarget: 2500, sortOrder: 0 }],
        profile,
      )[0].dailyTarget;
      return demoRepository.load({
        today: toDateKey(new Date()),
        locale,
        targetKcal: profile ? buildNutritionPlan(profile).targets.kcal : undefined,
        waterTargetMl: water,
        weightKg: profile?.weightKg,
      });
    },
    onSuccess: async (r) => {
      await refreshAll();
      Alert.alert(
        t('demo.loadedTitle'),
        t('demo.loadedBody', { meals: r.meals, workouts: r.sessions, habits: r.habitLogs, days: DEMO_DAYS }),
      );
    },
    onError: () => Alert.alert(t('demo.loadError'), t('common.tryAgain')),
  });

  const clear = useMutation({
    mutationFn: () => demoRepository.clear(),
    onSuccess: refreshAll,
    onError: () => Alert.alert(t('demo.clearError'), t('common.tryAgain')),
  });

  const confirmClear = () =>
    Alert.alert(t('demo.clearTitle'), t('demo.clearBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.remove'), style: 'destructive', onPress: () => clear.mutate() },
    ]);

  const busy = load.isPending || clear.isPending;
  const hasDemo = present.data === true;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="sparkles-outline" size={20} color={colors.primary} />
        <Text style={styles.title}>{t('demo.title')}</Text>
      </View>
      <Text style={styles.text}>
        {hasDemo
          ? t('demo.present')
          : t('demo.absent', { days: DEMO_DAYS })}
      </Text>
      <Pressable
        onPress={hasDemo ? confirmClear : () => load.mutate()}
        disabled={busy || present.isPending}
        style={({ pressed }) => [styles.button, hasDemo && styles.buttonDanger, (pressed || busy) && styles.dim]}
        accessibilityRole="button"
        accessibilityState={{ busy }}
      >
        {busy ? (
          <ActivityIndicator color={hasDemo ? colors.danger : colors.primary} />
        ) : (
          <Text style={[styles.buttonText, hasDemo && styles.buttonTextDanger]}>
            {t(hasDemo ? 'demo.clear' : 'demo.load')}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing(2) },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  text: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  button: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius,
    paddingVertical: spacing(3),
    alignItems: 'center',
  },
  buttonDanger: { borderColor: colors.danger },
  buttonText: { color: colors.primary, fontWeight: '600' },
  buttonTextDanger: { color: colors.danger },
  dim: { opacity: 0.7 },
}));
