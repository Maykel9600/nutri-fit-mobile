import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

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
import { parseDecimal } from '@/domain/numbers';
import { useI18n } from '@/i18n/useI18n';
import { haptics } from '@/lib/haptics';
import { CheckMark } from '@/ui/components/CheckMark';
import { ProgressBar } from '@/ui/components/ProgressBar';
import { StateView } from '@/ui/components/StateView';
import { pop, timing } from '@/ui/motion';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { useHabitsData, useSetHabitValue } from './habitQueries';

export function HabitsScreen() {
  const styles = useStyles();
  const { t, day } = useI18n();
  const data = useHabitsData();
  const [selected, setSelected] = useState<string | null>(null);
  const setValue = useSetHabitValue();

  if (data.isPending) return <StateView kind="loading" />;
  if (data.isError) {
    return <StateView kind="error" message={t('habits.loadError')} onRetry={() => void data.refetch()} />;
  }

  const date = selected ?? data.today;
  const values = data.byDate[date] ?? {};
  const status = dayStatus(data.habits, values);
  const save = (habitId: string, value: number) => {
    // Vibra solo al completar algo: más fuerte si con eso se cumple el día.
    const habit = data.habits.find((h) => h.id === habitId);
    if (habit && isHabitDone(habit, value) && !isHabitDone(habit, values[habitId])) {
      const completesDay = !status.completed && dayStatus(data.habits, { ...values, [habitId]: value }).completed;
      if (completesDay) haptics.success();
      else haptics.tick();
    }
    setValue.mutate({ date, habitId, value });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">
          {t('nav.habits')}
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
          <Text style={styles.dayLabel}>{day(date, data.today)}</Text>
          <Text style={[styles.dayCount, status.completed && styles.ok]} accessibilityLiveRegion="polite">
            {t('habits.done', { done: status.done, total: status.total })}
            {status.completed ? ` · ${t('habits.dayDone')}` : ''}
          </Text>
        </View>

        {setValue.isError ? <Text style={styles.error}>{t('habits.saveError')}</Text> : null}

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
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, day, dayInitial } = useI18n();
  const required = Math.ceil(habits.length * DAY_GOAL_RATIO);
  return (
    <View style={styles.card}>
      <View style={styles.streakRow} accessible accessibilityLabel={`${t('habits.currentStreak')}: ${t('common.nDays', { n: streak })}`}>
        <StreakFlame streak={streak} />
        <View style={styles.flex}>
          <Text style={styles.streak}>{t('common.nDays', { n: streak })}</Text>
          <Text style={styles.muted}>{t('habits.currentStreak')} · {t('habits.best', { n: best })}</Text>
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
              accessibilityLabel={`${day(d, today)}: ${s.done}/${s.total}`}
            >
              <Text style={[styles.weekday, isSelected && styles.weekdaySelected]}>
                {dayInitial(d)}
              </Text>
              <View
                style={[
                  styles.dot,
                  s.completed ? styles.dotDone : s.done > 0 ? styles.dotPartial : null,
                  isSelected && styles.dotSelected,
                ]}
              >
                {s.completed ? (
                  <Ionicons name="checkmark" size={16} color={colors.onPrimary} />
                ) : (
                  <Text style={styles.dotText}>{s.done || ''}</Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.rule}>
        {t('habits.rule', { required, total: habits.length })}
      </Text>
    </View>
  );
}

/** La llama da un latido cuando la racha crece. */
function StreakFlame({ streak }: { streak: number }) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const previous = useRef(streak);

  useEffect(() => {
    if (streak > previous.current) scale.set(withSequence(withTiming(1.25, timing.press), withSpring(1, pop)));
    previous.current = streak;
  }, [scale, streak]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={animated}>
      <Ionicons name="flame" size={36} color={streak > 0 ? colors.warning : colors.border} />
    </Animated.View>
  );
}

function StreakBadge({ streak }: { streak: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  if (streak < 2) return null;
  return (
    <View style={styles.badge} accessibilityLabel={t('habits.inARow', { n: streak })}>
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
  const styles = useStyles();
  const { t, habitLabel } = useI18n();
  const done = isHabitDone(habit, value);
  return (
    <View style={[styles.card, styles.habitRow]}>
      <Pressable
        onPress={() => onChange(done ? 0 : 1)}
        style={styles.checkArea}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={habitLabel(habit)}
      >
        <CheckMark done={done} size={30} />
        <Text style={[styles.habitLabel, done && styles.habitDone]}>{habitLabel(habit)}</Text>
        <StreakBadge streak={streak} />
      </Pressable>
      {habit.id === 'creatine' ? (
        <Pressable
          onPress={() => router.push('/supplements')}
          hitSlop={10}
          accessibilityRole="link"
          accessibilityLabel={t('habits.guideA11y')}
        >
          <Text style={styles.link}>{t('habits.guide')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function QuantityHabit({ habit, value, streak, onChange }: HabitProps<number>) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, habitLabel, habitUnit } = useI18n();
  const { step } = quantityRule(habit.id);
  const unit = habitUnit(habit);
  const target = habit.dailyTarget ?? 0;
  const done = isHabitDone(habit, value);
  const ratio = target > 0 ? Math.min(1, value / target) : 0;
  const change = (v: number) => onChange(clampQuantity(habit.id, v));

  return (
    <View style={styles.card}>
      <View style={styles.quantityHeader}>
        <CheckMark done={done} size={22} />
        <Text style={styles.habitLabel}>{habitLabel(habit)}</Text>
        <StreakBadge streak={streak} />
        <Text style={styles.target}>
          {t('habits.target', { n: target, unit })}
        </Text>
      </View>

      <ProgressBar ratio={ratio} color={done ? colors.primary : colors.protein} height={8} />

      <View style={styles.stepper}>
        <StepButton icon="remove" label={t('habits.remove', { n: step, unit })} onPress={() => change(value - step)} disabled={value <= 0} />
        {/* key: si el valor cambia desde fuera (botones), el campo se reinicia con el nuevo valor */}
        <QuantityInput key={value} value={value} unit={unit} label={habitLabel(habit)} onCommit={change} />
        <StepButton icon="add" label={t('habits.add', { n: step, unit })} onPress={() => change(value + step)} />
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
  unit: string;
  label: string;
  onCommit: (v: number) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, input, decimal } = useI18n();
  const [text, setText] = useState(value ? input(value) : '');
  const commit = () => {
    const parsed = text.trim() ? parseDecimal(text, decimal) : 0;
    if (parsed !== null && parsed !== value) onCommit(parsed);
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
        accessibilityLabel={t('habits.inUnit', { label, unit })}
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
  const styles = useStyles();
  const { colors } = useTheme();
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

const useStyles = createStyles((colors) => ({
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
    backgroundColor: colors.warningSoft,
  },
  badgeText: { color: colors.warning, fontSize: 12, fontWeight: '700' },
  quantityHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing(2) },
  target: { color: colors.muted, fontSize: 13, marginLeft: 'auto' },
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
}));
