import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import type { DaySummary } from '@/domain/summary/weekly';
import { useI18n } from '@/i18n/useI18n';
import { timing } from '@/ui/motion';
import { createStyles, spacing } from '@/ui/theme';

const PLOT_HEIGHT = 150;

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
  const styles = useStyles();
  const { t, int, dayInline, dayInitial } = useI18n();
  const maxKcal = Math.max(...days.map((d) => d.kcal), 0);
  // Margen superior: ni la barra más alta ni el objetivo tocan el techo.
  const scaleMax = Math.max(maxKcal, (targetKcal ?? 0) * 1.15, 1) * 1.08;
  const y = (kcal: number) => (kcal / scaleMax) * PLOT_HEIGHT;
  const hasSelection = days.some((d) => d.date === selected && d.kcal > 0);

  return (
    <View accessibilityLabel={t('summary.a11y.chart')} accessible={false}>
      {targetKcal ? (
        // Clave de la línea fuera del área de barras: nunca se solapa con una barra alta.
        <View style={styles.key}>
          <View style={styles.keySwatch} />
          <Text style={styles.keyText}>{t('summary.targetKcal', { n: targetKcal })}</Text>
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
                accessibilityLabel={`${dayInline(d.date, '')}: ${
                  d.kcalStatus !== 'future' && d.kcal > 0
                    ? `${int(d.kcal)} kcal`
                    : t(d.kcalStatus === 'future' ? 'status.future' : 'status.none')
                }`}
              >
                {h > 0 ? (
                  <Bar height={h} dim={dim} index={i} />
                ) : d.kcalStatus !== 'future' ? (
                  <View style={styles.emptyStub} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.axis}>
        {days.map((d) => (
          <Text
            key={d.date}
            style={[styles.axisLabel, d.date === selected && styles.axisLabelSelected, d.kcalStatus === 'future' && styles.future]}
          >
            {dayInitial(d.date)}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Crece desde la base al aparecer, de lunes a domingo; seleccionar un día no la vuelve a animar. */
function Bar({ height, dim, index }: { height: number; dim: boolean; index: number }) {
  const styles = useStyles();
  const grow = useSharedValue(0);

  useEffect(() => {
    grow.set(withDelay(index * 40, withTiming(1, timing.progress)));
  }, [grow, index]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.get() }] }));
  return <Animated.View style={[styles.bar, { height }, dim && styles.barDim, animated]} />;
}

const useStyles = createStyles((colors) => ({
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
    transformOrigin: 'bottom',
  },
  barDim: { opacity: 0.35 },
  emptyStub: { width: '56%', height: 2, backgroundColor: colors.border, borderRadius: 1 },
  axis: { flexDirection: 'row', gap: 2, marginTop: spacing(2) },
  axisLabel: { flex: 1, textAlign: 'center', color: colors.muted, fontSize: 12, fontWeight: '600' },
  axisLabelSelected: { color: colors.text },
  future: { opacity: 0.4 },
}));
