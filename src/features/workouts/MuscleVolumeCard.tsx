import { Text, View } from 'react-native';

import { strengthGroups, WEEKLY_SETS } from '@/domain/workouts/routines';
import { useI18n } from '@/i18n/useI18n';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { useWeeklySets } from './workoutQueries';

/** Series completadas por grupo muscular en la semana en curso. */
export function MuscleVolumeCard({ from, to }: { from: string; to: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const sets = useWeeklySets(from, to).data;
  if (!sets || strengthGroups.every((g) => !sets[g])) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {t('volume.title')}
      </Text>
      {strengthGroups.map((g) => {
        const n = sets[g] ?? 0;
        return (
          <View key={g} style={styles.row} accessible accessibilityLabel={t('volume.a11y', { muscle: t(`muscle.${g}`), n })}>
            <Text style={styles.label}>{t(`muscle.${g}`)}</Text>
            <View style={styles.bar}>
              <ProgressBar ratio={Math.min(1, n / WEEKLY_SETS.max)} color={colors.primary} height={8} growOnMount />
            </View>
            <Text style={styles.value}>{n}</Text>
          </View>
        );
      })}
      <Text style={styles.muted}>{t('volume.hint', WEEKLY_SETS)}</Text>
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
    gap: spacing(2.5),
  },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing(3) },
  label: { width: 72, color: colors.text, fontSize: 14 },
  bar: { flex: 1 },
  value: { width: 28, textAlign: 'right', color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
  muted: { color: colors.muted, fontSize: 12, lineHeight: 17 },
}));
