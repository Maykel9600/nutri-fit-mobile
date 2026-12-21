import { Text, View } from 'react-native';

import { dayProgress, type Progress } from '@/domain/diary/diary';
import type { PortionNutrients } from '@/domain/foods/portion';
import type { MacroTargets } from '@/domain/nutrition/types';
import { useI18n } from '@/i18n/useI18n';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

interface Props {
  totals: PortionNutrients;
  /** Sin perfil no hay objetivos: se muestran solo los totales. */
  targets?: MacroTargets;
}

export function DailyTotalsCard({ totals, targets }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, int } = useI18n();
  if (!targets) {
    return (
      <View style={styles.card}>
        <Text style={styles.kcal}>{int(totals.kcal)} kcal</Text>
        <Text style={styles.muted}>{t('diary.completeProfile')}</Text>
      </View>
    );
  }

  const p = dayProgress(totals, targets);
  const remaining = p.kcal.remaining;

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`${t('diary.a11y.kcal', { n: totals.kcal, target: targets.kcal })} ${
        remaining >= 0 ? t('diary.left', { n: remaining }) : t('diary.over', { n: int(-remaining) })
      }.`}
    >
      <View style={styles.kcalRow}>
        <Text style={styles.kcal}>
          {int(totals.kcal)}
          <Text style={styles.kcalTarget}> / {int(targets.kcal)} kcal</Text>
        </Text>
        <Text style={[styles.remaining, p.kcal.over && styles.over]}>
          {remaining >= 0 ? t('diary.left', { n: int(remaining) }) : t('diary.over', { n: int(-remaining) })}
        </Text>
      </View>
      <Bar progress={p.kcal} color={colors.primary} height={10} />

      <View style={styles.macros}>
        <MacroBar label={t('macro.protein')} progress={p.protein} color={colors.protein} />
        <MacroBar label={t('macro.carbsShort')} progress={p.carbs} color={colors.carbs} />
        <MacroBar label={t('macro.fat')} progress={p.fat} color={colors.fat} />
      </View>
    </View>
  );
}

function MacroBar({ label, progress, color }: { label: string; progress: Progress; color: string }) {
  const styles = useStyles();
  const { int } = useI18n();
  return (
    <View style={styles.macro}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Bar progress={progress} color={color} height={6} />
      <Text style={[styles.macroValue, progress.over && styles.over]}>
        {int(progress.consumed)} / {int(progress.target)} g
      </Text>
    </View>
  );
}

function Bar({ progress, color, height }: { progress: Progress; color: string; height: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.track, { height, borderRadius: height / 2 }]}>
      <View
        style={{
          width: `${progress.ratio * 100}%`,
          height,
          borderRadius: height / 2,
          backgroundColor: progress.over ? colors.warning : color,
        }}
      />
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
  kcalRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: spacing(2) },
  kcal: { color: colors.text, fontSize: 26, fontWeight: '700' },
  kcalTarget: { color: colors.muted, fontSize: 15, fontWeight: '400' },
  remaining: { color: colors.primary, fontWeight: '600' },
  over: { color: colors.warning },
  muted: { color: colors.muted },
  track: { backgroundColor: colors.border, overflow: 'hidden' },
  macros: { flexDirection: 'row', gap: spacing(3) },
  macro: { flex: 1, gap: spacing(1) },
  macroLabel: { color: colors.muted, fontSize: 12 },
  macroValue: { color: colors.text, fontSize: 12, fontWeight: '600' },
}));
