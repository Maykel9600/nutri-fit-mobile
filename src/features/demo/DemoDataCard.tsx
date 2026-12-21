import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { demoRepository } from '@/data/demo/demoRepository';
import { DEMO_DAYS } from '@/data/demo/demoGenerator';
import { toDateKey } from '@/domain/diary/dates';
import { personalizeHabits } from '@/domain/habits/habits';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { colors, radius, spacing } from '@/ui/theme';

const DEMO_KEY = ['demo', 'present'] as const;

/** Carga/quita datos de ejemplo de las dos últimas semanas para enseñar la app. */
export function DemoDataCard() {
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
        targetKcal: profile ? buildNutritionPlan(profile).targets.kcal : undefined,
        waterTargetMl: water,
      });
    },
    onSuccess: async (r) => {
      await refreshAll();
      Alert.alert(
        'Datos de ejemplo cargados',
        `${r.meals} alimentos en el diario, ${r.sessions} entrenos y ${r.habitLogs} registros de hábitos de los últimos ${DEMO_DAYS} días. Los días con datos tuyos no se han tocado.`,
      );
    },
    onError: () => Alert.alert('No se pudieron cargar', 'Inténtalo de nuevo.'),
  });

  const clear = useMutation({
    mutationFn: () => demoRepository.clear(),
    onSuccess: refreshAll,
    onError: () => Alert.alert('No se pudieron quitar', 'Inténtalo de nuevo.'),
  });

  const confirmClear = () =>
    Alert.alert('¿Quitar los datos de ejemplo?', 'Se borran solo los datos de demostración; lo que hayas registrado tú se conserva.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => clear.mutate() },
    ]);

  const busy = load.isPending || clear.isPending;
  const hasDemo = present.data === true;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Ionicons name="sparkles-outline" size={20} color={colors.primary} />
        <Text style={styles.title}>Datos de ejemplo</Text>
      </View>
      <Text style={styles.text}>
        {hasDemo
          ? 'Hay datos de ejemplo cargados. Puedes quitarlos cuando quieras sin perder tus propios registros.'
          : `Rellena los últimos ${DEMO_DAYS} días con comidas, entrenos y hábitos de ejemplo para ver el resumen semanal, las rachas y los récords en acción.`}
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
            {hasDemo ? 'Quitar datos de ejemplo' : 'Cargar datos de ejemplo'}
          </Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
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
});
