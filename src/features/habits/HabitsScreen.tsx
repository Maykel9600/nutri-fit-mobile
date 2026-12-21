import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatDayLabel, fromDateKey } from '@/domain/diary/dates';
import {
  clampQuantity,
  dayStatus,
  DAY_GOAL_RATIO,
  type Habit,
  habitStreak,
  isHabitDone,
  lastDays,
  quantityRule,
  type ValuesByDate,
} from '@/domain/habits/habits';
import { StateView } from '@/ui/components/StateView';
import { capitalizeFirst } from '@/lib/text';
import { colors, radius, spacing } from '@/ui/theme';

import { useHabitsData, useSetHabitValue } from './habitQueries';

const WEEKDAY_INITIALS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function HabitsScreen() {
  const data = useHabitsData();
  const [selected, setSelected] = useState<string | null>(null);
  const setValue = useSetHabitValue();

  if (data.isPending) return <StateView kind="loading" />;
  if (data.isError) {
    return <StateView kind="error" message="No se pudieron leer tus hábitos." onRetry={() => void data.refetch()} />;
  }

  const date = selected ?? data.today;
  const values = data.byDate[date] ?? {};
  const status = dayStatus(data.habits, values);
  const save = (habitId: string, value: number) => setValue.mutate({ date, habitId, value });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">
          Hábitos
        </Text>

        <StreakCard
          streak={data.stats.streak}
          best={data.stats.best}
          habits={data.habits}
          byDate={data.byDate}
          today={data.today}
          selected={date}
          onSelect={setSelected}
        />

        <View style={styles.dayHeader}>
          <Text style={styles.dayLabel}>{capitalizeFirst(formatDayLabel(date, data.today))}</Text>
          <Text style={[styles.dayCount, status.completed && styles.ok]} accessibilityLiveRegion="polite">
            {status.done}/{status.total} hechos{status.completed ? ' · día cumplido ✓' : ''}
          </Text>
        </View>

        {setValue.isError ? <Text style={styles.error}>No se pudo guardar el último cambio.</Text> : null}

        {data.habits.map((h) =>
          h.kind === 'boolean' ? (
            <BooleanHabit
              key={h.id}
              habit={h}
              value={values[h.id]}
              streak={habitStreak(h, data.byDate, data.today)}
              onChange={(v) => save(h.id, v)}
            />
          ) : (
            <QuantityHabit
              key={h.id}
              habit={h}
              value={values[h.id] ?? 0}
              streak={habitStreak(h, data.byDate, data.today)}
              onChange={(v) => save(h.id, v)}
            />
          ),
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

interface StreakCardProps {
  streak: number;
  best: number;
  habits: Habit[];
  byDate: ValuesByDate;
  today: string;
  selected: string;
  onSelect: (date: string) => void;
}

function StreakCard({ streak, best, habits, byDate, today, selected, onSelect }: StreakCardProps) {
  const required = Math.ceil(habits.length * DAY_GOAL_RATIO);
  return (
    <View style={styles.card}>
      <View style={styles.streakRow} accessible accessibilityLabel={`Racha actual: ${plural(streak, 'día', 'días')}`}>
        <Ionicons name="flame" size={36} color={streak > 0 ? colors.warning : colors.border} />
        <View style={styles.flex}>
          <Text style={styles.streak}>{plural(streak, 'día', 'días')}</Text>
          <Text style={styles.muted}>Racha actual · mejor: {plural(best, 'día', 'días')}</Text>
        </View>
      </View>

      <View style={styles.week} accessibilityRole="tablist">
        {lastDays(today, 7).map((d) => {
          const s = dayStatus(habits, byDate[d]);
          const isSelected = d === selected;
          return (
            <Pressable
              key={d}
              onPress={() => onSelect(d)}
              style={styles.dayCell}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${formatDayLabel(d, today)}: ${s.done} de ${s.total}`}
            >
              <Text style={[styles.weekday, isSelected && styles.weekdaySelected]}>
                {WEEKDAY_INITIALS[fromDateKey(d).getDay()]}
              </Text>
              <View
                style={[
                  styles.dot,
                  s.completed ? styles.dotDone : s.done > 0 ? styles.dotPartial : null,
                  isSelected && styles.dotSelected,
                ]}
              >
                {s.completed ? (
                  <Ionicons name="checkmark" size={16} color={colors.bg} />
                ) : (
                  <Text style={styles.dotText}>{s.done || ''}</Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.rule}>
        Un día cuenta para la racha si cumples al menos {required} de {habits.length} hábitos. Toca un día para
        editarlo.
      </Text>
    </View>
  );
}

function StreakBadge({ streak }: { streak: number }) {
  if (streak < 2) return null;
  return (
    <View style={styles.badge} accessibilityLabel={`${streak} días seguidos`}>
      <Ionicons name="flame" size={12} color={colors.warning} />
      <Text style={styles.badgeText}>{streak}</Text>
    </View>
  );
}

interface HabitProps<T> {
  habit: Habit;
  value: T;
  streak: number;
  onChange: (value: number) => void;
}

function BooleanHabit({ habit, value, streak, onChange }: HabitProps<number | undefined>) {
  const done = isHabitDone(habit, value);
  return (
    <View style={[styles.card, styles.habitRow]}>
      <Pressable
        onPress={() => onChange(done ? 0 : 1)}
        style={styles.checkArea}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={habit.label}
      >
        <Ionicons
          name={done ? 'checkmark-circle' : 'ellipse-outline'}
          size={30}
          color={done ? colors.primary : colors.muted}
        />
        <Text style={[styles.habitLabel, done && styles.habitDone]}>{habit.label}</Text>
        <StreakBadge streak={streak} />
      </Pressable>
      {habit.id === 'creatine' ? (
        <Pressable
          onPress={() => router.push('/supplements')}
          hitSlop={10}
          accessibilityRole="link"
          accessibilityLabel="Ver pauta de suplementación"
        >
          <Text style={styles.link}>Ver pauta</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function QuantityHabit({ habit, value, streak, onChange }: HabitProps<number>) {
  const { step } = quantityRule(habit.id);
  const target = habit.dailyTarget ?? 0;
  const done = isHabitDone(habit, value);
  const ratio = target > 0 ? Math.min(1, value / target) : 0;
  const change = (v: number) => onChange(clampQuantity(habit.id, v));

  return (
    <View style={styles.card}>
      <View style={styles.quantityHeader}>
        <Ionicons
          name={done ? 'checkmark-circle' : 'ellipse-outline'}
          size={22}
          color={done ? colors.primary : colors.muted}
        />
        <Text style={styles.habitLabel}>{habit.label}</Text>
        <StreakBadge streak={streak} />
        <Text style={styles.target}>
          objetivo {fmt(target)} {habit.unit}
        </Text>
      </View>

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${ratio * 100}%` }, done && styles.fillDone]} />
      </View>

      <View style={styles.stepper}>
        <StepButton icon="remove" label={`Quitar ${fmt(step)} ${habit.unit}`} onPress={() => change(value - step)} disabled={value <= 0} />
        {/* key: si el valor cambia desde fuera (botones), el campo se reinicia con el nuevo valor */}
        <QuantityInput key={value} value={value} unit={habit.unit} label={habit.label} onCommit={change} />
        <StepButton icon="add" label={`Añadir ${fmt(step)} ${habit.unit}`} onPress={() => change(value + step)} />
      </View>
    </View>
  );
}

function QuantityInput({
  value,
  unit,
  label,
  onCommit,
}: {
  value: number;
  unit?: string;
  label: string;
  onCommit: (v: number) => void;
}) {
  const [text, setText] = useState(value ? fmt(value).replace(/\./g, '') : '');
  const commit = () => {
    const parsed = Number(text.replace(/\./g, '').replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed !== value) onCommit(parsed);
  };
  return (
    <View style={styles.inputBox}>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={commit}
        onSubmitEditing={commit}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        style={styles.input}
        selectTextOnFocus
        accessibilityLabel={`${label} en ${unit ?? 'unidades'}`}
      />
      <Text style={styles.unit}>{unit}</Text>
    </View>
  );
}

function StepButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: 'add' | 'remove';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.stepButton, (pressed || disabled) && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(3), paddingBottom: spacing(12) },
  title: { color: colors.text, fontSize: 28, fontWeight: '700' },
  flex: { flex: 1 },
  muted: { color: colors.muted, fontSize: 13 },
  ok: { color: colors.primary },
  error: { color: colors.danger },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  streakRow: { flexDirection: 'row', alignItems: 'center', gap: spacing(3) },
  streak: { color: colors.text, fontSize: 24, fontWeight: '700' },
  week: { flexDirection: 'row', justifyContent: 'space-between' },
  dayCell: { alignItems: 'center', gap: spacing(1), paddingHorizontal: spacing(1) },
  weekday: { color: colors.muted, fontSize: 12 },
  weekdaySelected: { color: colors.text, fontWeight: '700' },
  dot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: colors.primary, borderColor: colors.primary },
  dotPartial: { borderColor: colors.warning },
  dotSelected: { transform: [{ scale: 1.15 }], borderColor: colors.text },
  dotText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
  rule: { color: colors.muted, fontSize: 12 },
  dayHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: spacing(2) },
  dayLabel: { color: colors.text, fontSize: 18, fontWeight: '700' },
  dayCount: { color: colors.muted, fontWeight: '600' },
  habitRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing(3) },
  checkArea: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing(3) },
  habitLabel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  habitDone: { color: colors.muted, textDecorationLine: 'line-through' },
  link: { color: colors.primary, fontWeight: '600' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing(1.5),
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#2A2414',
  },
  badgeText: { color: colors.warning, fontSize: 12, fontWeight: '700' },
  quantityHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing(2) },
  target: { color: colors.muted, fontSize: 13, marginLeft: 'auto' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.protein },
  fillDone: { backgroundColor: colors.primary },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing(3) },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.4 },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    paddingHorizontal: spacing(3),
    backgroundColor: colors.bg,
  },
  input: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '600', paddingVertical: spacing(2), textAlign: 'center' },
  unit: { color: colors.muted },
});
