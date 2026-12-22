import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { Modal, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useI18n } from '@/i18n/useI18n';
import { haptics } from '@/lib/haptics';
import { Button } from '@/ui/components/Button';
import { Model3D } from '@/ui/components/Model3D';
import { staggerEnter } from '@/ui/motion';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

export interface WorkoutResult {
  name: string;
  exercises: number;
  sets: number;
  volumeKg: number;
  records: number;
}

/** Cierre del entreno: el momento de celebración de la app. */
export function WorkoutDoneModal({ result, onClose }: { result: WorkoutResult; onClose: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, int } = useI18n();

  useEffect(() => haptics.success(), []);

  const stats = [
    { label: t('workout.exercises', { n: result.exercises }), value: int(result.exercises) },
    { label: t('workout.sets', { n: result.sets }), value: int(result.sets) },
    { label: t('workout.volumeKg'), value: int(result.volumeKg) },
  ];

  return (
    <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Model3D name={result.records > 0 ? 'trophy' : 'dumbbell'} size={168} />
          <View style={styles.texts}>
            <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="polite">
              {t('workout.doneTitle')}
            </Text>
            <Text style={styles.muted}>{result.name}</Text>
          </View>
          <View style={styles.stats}>
            {stats.map((s, i) => (
              <Animated.View key={s.label} entering={staggerEnter(i)} style={styles.stat}>
                <Text style={styles.value}>{s.value}</Text>
                <Text style={styles.label}>{s.label}</Text>
              </Animated.View>
            ))}
          </View>
          {result.records > 0 ? (
            <Animated.View entering={staggerEnter(stats.length)} style={styles.records}>
              <Ionicons name="trophy" size={18} color={colors.warning} />
              <Text style={styles.recordsText}>{t('workout.records', { n: result.records })}</Text>
            </Animated.View>
          ) : null}
          <Text style={styles.muted}>{t('workout.habitMarked')}</Text>
          <View style={styles.action}>
            <Button label={t('common.continue')} onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createStyles((colors) => ({
  backdrop: { flex: 1, backgroundColor: '#000000A6', alignItems: 'center', justifyContent: 'center', padding: spacing(6) },
  card: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    gap: spacing(5),
    padding: spacing(6),
    backgroundColor: colors.card,
    borderRadius: radius * 2,
  },
  texts: { alignItems: 'center', gap: spacing(1) },
  title: { color: colors.text, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  muted: { color: colors.muted, textAlign: 'center' },
  stats: { flexDirection: 'row', alignSelf: 'stretch' },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  value: { color: colors.text, fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  label: { color: colors.muted, fontSize: 12, textAlign: 'center' },
  records: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(2),
    paddingVertical: spacing(2),
    paddingHorizontal: spacing(4),
    borderRadius: 999,
    backgroundColor: colors.warningSoft,
  },
  recordsText: { color: colors.warning, fontWeight: '700' },
  action: { alignSelf: 'stretch' },
}));
