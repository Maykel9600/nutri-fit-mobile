import { Text, View } from 'react-native';

import { dayProgress, FIBER_TARGET_G, type Progress } from '@/domain/diary/diary';
import type { PortionNutrients } from '@/domain/foods/portion';
import type { MacroTargets } from '@/domain/nutrition/types';
import { useI18n } from '@/i18n/useI18n';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { ProgressRing } from '@/ui/components/ProgressRing';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

interface Props {
  totals: PortionNutrients;
  /** Sin perfil no hay objetivos: se muestran solo los totales. */
  targets?: MacroTargets;
  /** Con anillo, para el resumen de Hoy; sin él, compacta para el diario. */
  ring?: boolean;
  fiber?: { grams: number; unknown: number };
}

export function DailyTotalsCard({ totals, targets, ring = false, fiber }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, int, num } = useI18n();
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
  const label = `${t('diary.a11y.kcal', { n: totals.kcal, target: targets.kcal })} ${
    remaining >= 0 ? t('diary.left', { n: remaining }) : t('diary.over', { n: int(-remaining) })
  }.`;
  const remainingText = (
    <Text style={[styles.remaining, p.kcal.over && styles.over]}>
      {remaining >= 0 ? t('diary.left', { n: int(remaining) }) : t('diary.over', { n: int(-remaining) })}
    </Text>
  );
  const macros = (
    <>
      <MacroBar label={t('macro.protein')} progress={p.protein} color={colors.protein} stacked={ring} />
      <MacroBar label={t('macro.carbsShort')} progress={p.carbs} color={colors.carbs} stacked={ring} />
      <MacroBar label={t('macro.fat')} progress={p.fat} color={colors.fat} stacked={ring} />
    </>
  );
  const fiberLine =
    fiber && totals.kcal > 0 ? (
      <Text style={styles.fiber}>
        {t('diary.fiber', { n: num(fiber.grams), target: FIBER_TARGET_G })}
        {fiber.unknown > 0 ? ` · ${t('diary.fiberUnknown', { n: fiber.unknown })}` : ''}
      </Text>
    ) : null;
  const kcalColor = p.kcal.over ? colors.warning : colors.primary;

  if (ring) {
    return (
      <View style={[styles.card, styles.ringCard]} accessible accessibilityLabel={label}>
        <ProgressRing ratio={p.kcal.ratio} color={kcalColor} size={148} strokeWidth={13}>
          <Text style={styles.ringKcal} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
            {int(totals.kcal)}
          </Text>
          <Text style={styles.ringTarget} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
            / {int(targets.kcal)} kcal
          </Text>
        </ProgressRing>
        <View style={styles.ringSide}>
          {remainingText}
          {macros}
          {fiberLine}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card} accessible accessibilityLabel={label}>
      <View style={styles.kcalRow}>
        <Text style={styles.kcal}>
          {int(totals.kcal)}
          <Text style={styles.kcalTarget}> / {int(targets.kcal)} kcal</Text>
        </Text>
        {remainingText}
      </View>
      <ProgressBar ratio={p.kcal.ratio} color={kcalColor} height={10} />

      <View style={styles.macros}>{macros}</View>
      {fiberLine}
    </View>
  );
}

interface MacroBarProps {
  label: string;
  progress: Progress;
  color: string;
  /** En columna junto al anillo; si no, en fila a partes iguales. */
  stacked: boolean;
}

function MacroBar({ label, progress, color, stacked }: MacroBarProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { int } = useI18n();
  return (
    <View style={[styles.macro, !stacked && styles.macroInRow]}>
      <Text style={styles.macroLabel}>{label}</Text>
      <ProgressBar
        ratio={progress.ratio}
        color={progress.over ? colors.warning : color}
        height={6}
        growOnMount={stacked}
      />
      <Text style={[styles.macroValue, progress.over && styles.over]}>
        {int(progress.consumed)} / {int(progress.target)} g
      </Text>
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
  fiber: { color: colors.muted, fontSize: 12 },
  ringCard: { flexDirection: 'row', alignItems: 'center', gap: spacing(5) },
  ringSide: { flex: 1, gap: spacing(2.5) },
  ringKcal: { color: colors.text, fontSize: 30, fontWeight: '700' },
  ringTarget: { color: colors.muted, fontSize: 13 },
  macros: { flexDirection: 'row', gap: spacing(3) },
  macro: { gap: spacing(1) },
  macroInRow: { flex: 1 },
  macroLabel: { color: colors.muted, fontSize: 12 },
  macroValue: { color: colors.text, fontSize: 12, fontWeight: '600' },
}));
