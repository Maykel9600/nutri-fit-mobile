import { useMemo, useState } from 'react';
import { type GestureResponderEvent, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { type Point, daysBetween } from '@/domain/body/body';
import { createStyles, spacing, useTheme } from '@/ui/theme';

const HEIGHT = 190;
const PAD = { top: 12, bottom: 10, left: 6, right: 8 };

interface Props {
  points: readonly Point[];
  /** Tendencia, con las mismas fechas que `points`. Sin ella, la línea une los propios puntos. */
  trend?: readonly Point[];
  goal?: number;
  selected?: string;
  onSelect: (date: string) => void;
  format: (value: number) => string;
  formatDate: (date: string) => string;
  accessibilityLabel: string;
  /** Leyenda; solo hace falta si hay más de una cosa dibujada. */
  legend?: { points: string; trend: string; goal: string };
}

/** Pasos redondos para tres o cuatro líneas de referencia. */
function ticks(min: number, max: number): number[] {
  const raw = (max - min) / 3;
  const base = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * base).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

/** Evolución de un valor en el tiempo. El detalle del punto elegido lo pinta quien la usa, en texto. */
export function TrendChart(props: Props) {
  const { points, trend, goal, selected, onSelect, format, formatDate, accessibilityLabel, legend } = props;
  const styles = useStyles();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);

  const scale = useMemo(() => {
    const values = [...points, ...(trend ?? [])].map((p) => p.value);
    if (goal !== undefined) values.push(goal);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    // Un margen mínimo evita que una variación de gramos parezca una montaña.
    const pad = Math.max((hi - lo) * 0.12, Math.abs(hi) * 0.01, 0.5);
    const min = lo - pad;
    const max = hi + pad;
    const span = Math.max(1, daysBetween(points[0].date, points.at(-1)!.date));
    const plot = width - PAD.left - PAD.right;
    return {
      x: (date: string) =>
        points.length === 1 ? width / 2 : PAD.left + (daysBetween(points[0].date, date) / span) * plot,
      y: (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (HEIGHT - PAD.top - PAD.bottom),
      ticks: ticks(min, max),
    };
  }, [points, trend, goal, width]);

  const line = trend ?? points;
  const path = line.map((p, i) => `${i ? 'L' : 'M'}${scale.x(p.date).toFixed(1)} ${scale.y(p.value).toFixed(1)}`).join(' ');
  const active = points.find((p) => p.date === selected);

  const pick = (e: GestureResponderEvent) => {
    const { locationX } = e.nativeEvent;
    const nearest = points.reduce((a, b) =>
      Math.abs(scale.x(b.date) - locationX) < Math.abs(scale.x(a.date) - locationX) ? b : a,
    );
    if (nearest.date !== selected) onSelect(nearest.date);
  };

  return (
    <View>
      {legend ? (
        <View style={styles.legend}>
          <View style={styles.key}>
            <View style={styles.dot} />
            <Text style={styles.label}>{legend.points}</Text>
          </View>
          <View style={styles.key}>
            <View style={styles.swatch} />
            <Text style={styles.label}>{legend.trend}</Text>
          </View>
          {goal !== undefined ? (
            <View style={styles.key}>
              <View style={styles.dashed} />
              <Text style={styles.label}>{legend.goal}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={styles.row}>
        <View style={styles.axis} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {width > 0
            ? scale.ticks.map((v) => (
                <Text key={v} style={[styles.label, styles.tick, { top: scale.y(v) - 8 }]} maxFontSizeMultiplier={1.2}>
                  {format(v)}
                </Text>
              ))
            : null}
        </View>
        <View
          style={styles.plot}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onResponderGrant={pick}
          onResponderMove={pick}
          accessible
          accessibilityRole="image"
          accessibilityLabel={accessibilityLabel}
        >
          {width > 0 ? (
            // Sin toques propios: así `locationX` se mide siempre desde el borde del gráfico.
            <Svg width={width} height={HEIGHT} pointerEvents="none">
              {scale.ticks.map((v) => (
                <Line key={v} x1={0} x2={width} y1={scale.y(v)} y2={scale.y(v)} stroke={colors.border} strokeWidth={1} />
              ))}
              {goal !== undefined ? (
                <Line
                  x1={0}
                  x2={width}
                  y1={scale.y(goal)}
                  y2={scale.y(goal)}
                  stroke={colors.muted}
                  strokeWidth={1.5}
                  strokeDasharray={[5, 4]}
                />
              ) : null}
              {active ? (
                <Line x1={scale.x(active.date)} x2={scale.x(active.date)} y1={0} y2={HEIGHT} stroke={colors.muted} strokeWidth={1} />
              ) : null}
              {trend
                ? points.map((p) => (
                    <Circle key={p.date} cx={scale.x(p.date)} cy={scale.y(p.value)} r={3} fill={colors.muted} opacity={0.55} />
                  ))
                : null}
              <Path d={path} stroke={colors.primary} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
              {!trend
                ? points.map((p, i) => (
                    <Circle key={i} cx={scale.x(p.date)} cy={scale.y(p.value)} r={4} fill={colors.primary} stroke={colors.card} strokeWidth={2} />
                  ))
                : null}
              {active ? (
                <Circle
                  cx={scale.x(active.date)}
                  cy={scale.y(active.value)}
                  r={6}
                  fill={trend ? colors.text : colors.primary}
                  stroke={colors.card}
                  strokeWidth={2}
                />
              ) : null}
            </Svg>
          ) : null}
        </View>
      </View>
      <View style={styles.dates}>
        <Text style={styles.label}>{formatDate(points[0].date)}</Text>
        {points.length > 1 ? <Text style={styles.label}>{formatDate(points.at(-1)!.date)}</Text> : null}
      </View>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing(4), marginBottom: spacing(2) },
  key: { flexDirection: 'row', alignItems: 'center', gap: spacing(1.5) },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.muted, opacity: 0.7 },
  swatch: { width: 16, height: 3, borderRadius: 2, backgroundColor: colors.primary },
  dashed: { width: 16, height: 0, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: colors.muted },
  row: { flexDirection: 'row' },
  axis: { width: 42, height: HEIGHT },
  tick: { position: 'absolute', left: 0, fontVariant: ['tabular-nums'] },
  plot: { flex: 1, height: HEIGHT },
  label: { color: colors.muted, fontSize: 12 },
  dates: { flexDirection: 'row', justifyContent: 'space-between', marginLeft: 42, marginTop: spacing(1) },
}));
