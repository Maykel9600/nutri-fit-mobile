import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { addDays, formatDayLabel, toDateKey } from '@/domain/diary/dates';
import { formatWeekRange, weekStart, type DaySummary, type Insight, type WeeklySummary } from '@/domain/summary/weekly';
import { StateView } from '@/ui/components/StateView';
import { colors, radius, spacing } from '@/ui/theme';

import { KcalWeekChart } from './KcalWeekChart';
import { useWeeklySummary } from './summaryQueries';

const fmt = (n: number) => n.toLocaleString('es-ES');
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function defaultSelection(week: WeeklySummary, today: string): string {
  if (week.days.some((d) => d.date === today)) return today;
  return [...week.days].reverse().find((d) => d.kcal > 0)?.date ?? week.start;
}

export function WeeklySummaryScreen() {
  const currentStart = weekStart(toDateKey(new Date()));
  const [start, setStart] = useState(currentStart);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const data = useWeeklySummary(start);

  const isCurrent = start === currentStart;

  const nav = (
    <View style={styles.nav}>
      <Pressable
        onPress={() => setStart(addDays(start, -7))}
        hitSlop={10}
        style={styles.navButton}
        accessibilityRole="button"
        accessibilityLabel="Semana anterior"
      >
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>
      <View style={styles.navCenter}>
        <Text style={styles.navTitle}>{isCurrent ? 'Esta semana' : 'Semana'}</Text>
        <Text style={styles.muted}>{formatWeekRange(start)}</Text>
      </View>
      <Pressable
        onPress={() => setStart(addDays(start, 7))}
        disabled={isCurrent}
        hitSlop={10}
        style={[styles.navButton, isCurrent && styles.disabled]}
        accessibilityRole="button"
        accessibilityLabel="Semana siguiente"
        accessibilityState={{ disabled: isCurrent }}
      >
        <Ionicons name="chevron-forward" size={22} color={colors.text} />
      </Pressable>
    </View>
  );

  if (data.isPending) {
    return (
      <View style={styles.screen}>
        <View style={styles.content}>{nav}</View>
        <StateView kind="loading" />
      </View>
    );
  }
  if (data.isError || !data.week) {
    return <StateView kind="error" message="No se pudo calcular el resumen." onRetry={data.refetch} />;
  }

  const { week, insights, targets, today } = data;
  const sel = selected[start] ?? defaultSelection(week, today);
  const selDay = week.days.find((d) => d.date === sel);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {nav}

      <View style={styles.tiles}>
        <Tile
          label="Media diaria"
          value={week.loggedDays ? `${fmt(week.avgKcal)}` : '—'}
          unit="kcal"
          hint={targets ? `objetivo ${fmt(targets.kcal)}` : undefined}
        />
        <Tile
          label="Proteína media"
          value={week.loggedDays ? `${fmt(week.avgProteinG)}` : '—'}
          unit="g"
          hint={targets ? `objetivo ${fmt(targets.proteinG)}` : undefined}
        />
        <Tile
          label="Entrenos"
          value={`${week.workouts}`}
          hint={week.volumeKg > 0 ? `${fmt(week.volumeKg)} kg de volumen` : 'sin volumen'}
        />
        <Tile label="Hábitos" value={`${week.habitDays}/${week.elapsedDays}`} hint="días cumplidos" />
      </View>

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardTitle}>Calorías por día</Text>
          <Text style={styles.muted}>
            {week.loggedDays
              ? `${week.kcalOnTargetDays}/${week.loggedDays} días cerrados en objetivo (±10 %)`
              : week.days.some((d) => d.kcalStatus === 'today')
                ? 'sin días cerrados todavía'
                : 'sin comidas registradas'}
          </Text>
        </View>
        <KcalWeekChart
          days={week.days}
          targetKcal={targets?.kcal}
          selected={sel}
          onSelect={(d) => setSelected((s) => ({ ...s, [start]: d }))}
        />
        {selDay ? <DayDetail day={selDay} today={today} /> : null}
      </View>

      {insights && insights.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Conclusiones</Text>
          {insights.map((ins) => (
            <InsightRow key={ins.text} insight={ins} />
          ))}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Día a día</Text>
        <View style={[styles.row, styles.headerRow]}>
          <Text style={[styles.cellDay, styles.th]}>Día</Text>
          <Text style={[styles.cell, styles.th]}>kcal</Text>
          <Text style={[styles.cell, styles.th]}>Prot.</Text>
          <Text style={[styles.cellSmall, styles.th]}>Entr.</Text>
          <Text style={[styles.cellSmall, styles.th]}>Háb.</Text>
        </View>
        {week.days.map((d) => (
          <TableRow key={d.date} day={d} today={today} />
        ))}
      </View>
    </ScrollView>
  );
}

function Tile({ label, value, unit, hint }: { label: string; value: string; unit?: string; hint?: string }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${value} ${unit ?? ''}. ${hint ?? ''}`}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.tileValue}>
        {value}
        {unit && value !== '—' ? <Text style={styles.tileUnit}> {unit}</Text> : null}
      </Text>
      {hint ? <Text style={styles.tileHint}>{hint}</Text> : null}
    </View>
  );
}

const STATUS_TEXT: Record<DaySummary['kcalStatus'], string> = {
  ok: 'en objetivo',
  over: 'por encima',
  under: 'por debajo',
  none: 'sin registros',
  today: 'en curso',
  future: 'próximamente',
};

function DayDetail({ day, today }: { day: DaySummary; today: string }) {
  const label = capitalize(formatDayLabel(day.date, today));
  if (day.kcalStatus === 'future') {
    return <Text style={styles.detail}>{label}: aún no ha llegado.</Text>;
  }
  return (
    <Text style={styles.detail} accessibilityLiveRegion="polite">
      <Text style={styles.detailStrong}>{label}</Text>
      {day.kcal > 0 ? ` · ${fmt(day.kcal)} kcal (${STATUS_TEXT[day.kcalStatus]}) · ${fmt(day.proteinG)} g proteína` : ' · sin comidas'}
      {day.workouts > 0 ? ` · ${day.workouts === 1 ? '1 entreno' : `${day.workouts} entrenos`}` : ''}
      {` · hábitos ${day.habitsDone}/${day.habitsTotal}`}
    </Text>
  );
}

const INSIGHT_ICON = {
  good: { name: 'checkmark-circle', color: colors.primary },
  warning: { name: 'alert-circle', color: colors.warning },
  info: { name: 'information-circle', color: colors.muted },
} as const;

function InsightRow({ insight }: { insight: Insight }) {
  const icon = INSIGHT_ICON[insight.tone];
  return (
    <View style={styles.insight}>
      <Ionicons name={icon.name} size={20} color={icon.color} />
      <Text style={styles.insightText}>{insight.text}</Text>
    </View>
  );
}

function TableRow({ day, today }: { day: DaySummary; today: string }) {
  const future = day.kcalStatus === 'future';
  const label = formatDayLabel(day.date, today);
  return (
    <View style={[styles.row, future && styles.futureRow]}>
      <Text style={styles.cellDay} numberOfLines={1}>
        {capitalize(label)}
      </Text>
      <Text style={styles.cell}>
        {day.kcal > 0 ? fmt(day.kcal) : '—'}
        {day.kcalStatus === 'over' ? ' ↑' : day.kcalStatus === 'under' ? ' ↓' : ''}
      </Text>
      <Text style={styles.cell}>{day.kcal > 0 ? `${fmt(day.proteinG)} g` : '—'}</Text>
      <Text style={styles.cellSmall}>{day.workouts > 0 ? '✓' : future ? '' : '—'}</Text>
      <Text style={styles.cellSmall}>{future ? '' : `${day.habitsDone}/${day.habitsTotal}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(12) },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  navCenter: { alignItems: 'center' },
  navTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  disabled: { opacity: 0.3 },
  muted: { color: colors.muted, fontSize: 13 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing(3) },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3.5),
    gap: 2,
  },
  tileValue: { color: colors.text, fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tileUnit: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  tileHint: { color: colors.muted, fontSize: 12 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  cardHead: { gap: 2 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  detail: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  detailStrong: { color: colors.text, fontWeight: '600' },
  insight: { flexDirection: 'row', gap: spacing(2.5), alignItems: 'flex-start' },
  insightText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing(2),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  headerRow: { borderTopWidth: 0, paddingVertical: 0 },
  th: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  futureRow: { opacity: 0.45 },
  cellDay: { flex: 2.2, color: colors.text, fontSize: 13 },
  cell: { flex: 1.3, color: colors.text, fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] },
  cellSmall: { flex: 0.9, color: colors.text, fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
