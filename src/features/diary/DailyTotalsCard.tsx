import { StyleSheet, Text, View } from 'react-native';

import { dayProgress, type Progress } from '@/domain/diary/diary';
import type { PortionNutrients } from '@/domain/foods/portion';
import type { MacroTargets } from '@/domain/nutrition/types';
import { colors, radius, spacing } from '@/ui/theme';

const fmt = (n: number) => Math.round(n).toLocaleString('es-ES');

interface Props {
  totals: PortionNutrients;
  /** Sin perfil no hay objetivos: se muestran solo los totales. */
  targets?: MacroTargets;
}

export function DailyTotalsCard({ totals, targets }: Props) {
  if (!targets) {
    return (
      <View style={styles.card}>
        <Text style={styles.kcal}>{fmt(totals.kcal)} kcal</Text>
        <Text style={styles.muted}>Completa tu perfil para ver tus objetivos diarios.</Text>
      </View>
    );
  }

  const p = dayProgress(totals, targets);
  const remaining = p.kcal.remaining;

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`${fmt(totals.kcal)} de ${fmt(targets.kcal)} kilocalorías. ${
        remaining >= 0 ? `Quedan ${fmt(remaining)}` : `Te has pasado ${fmt(-remaining)}`
      }.`}
    >
      <View style={styles.kcalRow}>
        <Text style={styles.kcal}>
          {fmt(totals.kcal)}
          <Text style={styles.kcalTarget}> / {fmt(targets.kcal)} kcal</Text>
        </Text>
        <Text style={[styles.remaining, p.kcal.over && styles.over]}>
          {remaining >= 0 ? `Quedan ${fmt(remaining)}` : `+${fmt(-remaining)} sobre el objetivo`}
        </Text>
      </View>
      <Bar progress={p.kcal} color={colors.primary} height={10} />

      <View style={styles.macros}>
        <MacroBar label="Proteína" progress={p.protein} color={colors.protein} />
        <MacroBar label="Carbos" progress={p.carbs} color={colors.carbs} />
        <MacroBar label="Grasa" progress={p.fat} color={colors.fat} />
      </View>
    </View>
  );
}

function MacroBar({ label, progress, color }: { label: string; progress: Progress; color: string }) {
  return (
    <View style={styles.macro}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Bar progress={progress} color={color} height={6} />
      <Text style={[styles.macroValue, progress.over && styles.over]}>
        {fmt(progress.consumed)} / {fmt(progress.target)} g
      </Text>
    </View>
  );
}

function Bar({ progress, color, height }: { progress: Progress; color: string; height: number }) {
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

const styles = StyleSheet.create({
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
});
