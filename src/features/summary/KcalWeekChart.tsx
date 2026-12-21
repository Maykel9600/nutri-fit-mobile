import { Pressable, StyleSheet, Text, View } from 'react-native';

import { WEEKDAY_SHORT, type DaySummary } from '@/domain/summary/weekly';
import { colors, spacing } from '@/ui/theme';

const PLOT_HEIGHT = 150;
const fmt = (n: number) => n.toLocaleString('es-ES');

interface Props {
  days: readonly DaySummary[];
  targetKcal?: number;
  selected: string;
  onSelect: (date: string) => void;
}

/**
 * Barras de calorías por día con la línea de objetivo.
 * Una sola serie → un solo color y sin leyenda; la línea de objetivo lleva su etiqueta.
 * El detalle de cada barra aparece al tocarla (y en la tabla de debajo, que hace de vista accesible).
 */
export function KcalWeekChart({ days, targetKcal, selected, onSelect }: Props) {
  const maxKcal = Math.max(...days.map((d) => d.kcal), 0);
  // Margen superior: ni la barra más alta ni el objetivo tocan el techo.
  const scaleMax = Math.max(maxKcal, (targetKcal ?? 0) * 1.15, 1) * 1.08;
  const y = (kcal: number) => (kcal / scaleMax) * PLOT_HEIGHT;
  const hasSelection = days.some((d) => d.date === selected && d.kcal > 0);

  return (
    <View accessibilityLabel="Gráfico de calorías por día" accessible={false}>
      {targetKcal ? (
        // Clave de la línea fuera del área de barras: nunca se solapa con una barra alta.
        <View style={styles.key}>
          <View style={styles.keySwatch} />
          <Text style={styles.keyText}>Objetivo {fmt(targetKcal)} kcal</Text>
        </View>
      ) : null}
      <View style={[styles.plot, { height: PLOT_HEIGHT }]}>
        {/* Línea base */}
        <View style={[styles.baseline, { bottom: 0 }]} />

        {/* Línea de objetivo con etiqueta directa */}
        {targetKcal ? (
          <View style={[styles.targetWrap, { bottom: y(targetKcal) }]} pointerEvents="none">
            <View style={styles.targetLine} />
          </View>
        ) : null}

        <View style={styles.bars}>
          {days.map((d, i) => {
            const isSelected = d.date === selected;
            const dim = hasSelection && !isSelected;
            const h = d.kcal > 0 ? Math.max(4, y(d.kcal)) : 0;
            return (
              <Pressable
                key={d.date}
                onPress={() => onSelect(d.date)}
                style={styles.slot}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={
                  d.kcalStatus === 'future'
                    ? `${WEEKDAY_SHORT[i]}: día futuro`
                    : d.kcal > 0
                      ? `${WEEKDAY_SHORT[i]}: ${fmt(d.kcal)} kilocalorías`
                      : `${WEEKDAY_SHORT[i]}: sin registros`
                }
              >
                {h > 0 ? (
                  <View style={[styles.bar, { height: h }, dim && styles.barDim]} />
                ) : d.kcalStatus !== 'future' ? (
                  <View style={styles.emptyStub} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.axis}>
        {days.map((d, i) => (
          <Text
            key={d.date}
            style={[styles.axisLabel, d.date === selected && styles.axisLabelSelected, d.kcalStatus === 'future' && styles.future]}
          >
            {WEEKDAY_SHORT[i]}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { position: 'relative', marginTop: spacing(3) },
  baseline: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.border },
  targetWrap: { position: 'absolute', left: 0, right: 0, zIndex: 2 },
  targetLine: {
    height: 0,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.muted,
  },
  key: { flexDirection: 'row', alignItems: 'center', gap: spacing(2), alignSelf: 'flex-end' },
  keySwatch: { width: 18, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.muted },
  keyText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: '100%', gap: 2 },
  slot: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: {
    width: '56%',
    backgroundColor: colors.primary,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  barDim: { opacity: 0.35 },
  emptyStub: { width: '56%', height: 2, backgroundColor: colors.border, borderRadius: 1 },
  axis: { flexDirection: 'row', gap: 2, marginTop: spacing(2) },
  axisLabel: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, fontWeight: '600' },
  axisLabelSelected: { color: colors.text },
  future: { opacity: 0.4 },
});
