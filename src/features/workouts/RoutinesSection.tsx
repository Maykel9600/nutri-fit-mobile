import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { toDateKey } from '@/domain/diary/dates';
import { type Routine, TEMPLATE_EXERCISES, TEMPLATES } from '@/domain/workouts/routines';
import { useI18n } from '@/i18n/useI18n';
import { Chip } from '@/ui/components/Chip';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { useRoutineDraft } from './useRoutineDraft';
import { useExercises, useRoutines, useStartRoutine } from './workoutQueries';

/** Rutinas guardadas y plantillas, en la pestaña Entreno. */
export function RoutinesSection({ busy }: { busy: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, exerciseName } = useI18n();
  const routines = useRoutines();
  const catalog = useExercises();
  const start = useStartRoutine();
  const edit = useRoutineDraft((s) => s.start);
  if (!routines.data) return null;

  const names = new Map(catalog.data?.map((e) => [e.id, exerciseName(e.id, e.name)]));
  const open = (routine?: Partial<Routine>) => {
    edit(routine);
    router.push('/routine');
  };
  const onStart = (r: Routine) => {
    if (busy) return Alert.alert(t('routine.active'));
    start.mutate(
      { date: toDateKey(new Date()), routine: r },
      {
        onSuccess: (id) => router.push({ pathname: '/workout/[id]', params: { id } }),
        onError: () => Alert.alert(t('workout.error.start'), t('common.tryAgain')),
      },
    );
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          {t('routine.title')}
        </Text>
        <Pressable onPress={() => open()} hitSlop={12} style={styles.new} accessibilityRole="button" accessibilityLabel={t('routine.new')}>
          <Ionicons name="add" size={18} color={colors.primary} />
          <Text style={styles.newText}>{t('routine.new')}</Text>
        </Pressable>
      </View>
      {routines.data.map((r) => (
        <View key={r.id} style={styles.row}>
          <Pressable onPress={() => open(r)} style={styles.info} accessibilityRole="button" accessibilityLabel={t('routine.edit', { name: r.name })}>
            <Text style={styles.name}>{r.name}</Text>
            <Text style={styles.muted} numberOfLines={1}>
              {r.exercises.map((e) => names.get(e.exerciseId)).filter(Boolean).join(', ')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onStart(r)}
            disabled={start.isPending}
            style={({ pressed }) => [styles.play, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={t('routine.start', { name: r.name })}
          >
            <Ionicons name="play" size={18} color={colors.onPrimary} />
          </Pressable>
        </View>
      ))}
      {routines.data.length === 0 ? (
        <>
          <Text style={styles.muted}>{t('routine.none')}</Text>
          <Text style={styles.muted}>{t('routine.templates')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {TEMPLATES.map((k) => (
              <Chip
                key={k}
                label={t(`routine.template.${k}`)}
                onPress={() => open({ name: t(`routine.template.${k}`), exercises: TEMPLATE_EXERCISES[k] })}
              />
            ))}
          </ScrollView>
        </>
      ) : null}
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
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  new: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  newText: { color: colors.primary, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing(3),
  },
  info: { flex: 1, gap: 2, minHeight: 44, justifyContent: 'center' },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  pressed: { opacity: 0.7 },
  chips: { gap: spacing(2) },
}));
