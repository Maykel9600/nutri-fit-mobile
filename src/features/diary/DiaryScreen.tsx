import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { LayoutAnimationConfig } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { addDays, toDateKey } from '@/domain/diary/dates';
import { fiberSummary, groupByMeal, type MealGroup, sumNutrients } from '@/domain/diary/diary';
import { isQuickEntry, type MealEntry, type MealType } from '@/domain/diary/types';
import { buildNutritionPlan } from '@/domain/nutrition/calculations';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { useI18n } from '@/i18n/useI18n';
import { Button } from '@/ui/components/Button';
import { StateView } from '@/ui/components/StateView';
import { reflow, rowEnter, rowExit, toastEnter, toastExit } from '@/ui/motion';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { DailyTotalsCard } from './DailyTotalsCard';
import { useCopyMeals, useDiaryDay, useLastDates, useUndoCopy } from './diaryQueries';

const UNDO_MS = 8000;

export function DiaryScreen() {
  const { t, day: dayLabel, dayShort } = useI18n();
  const styles = useStyles();
  const { colors } = useTheme();
  const today = toDateKey(new Date());
  const [date, setDate] = useState(today);
  const day = useDiaryDay(date);
  const profile = useProfileStore((s) => s.profile);
  const targets = useMemo(() => (profile ? buildNutritionPlan(profile).targets : undefined), [profile]);

  const groups = useMemo(() => groupByMeal(day.data ?? []), [day.data]);
  const totals = useMemo(() => sumNutrients(day.data ?? []), [day.data]);

  const lastDates = useLastDates(date).data ?? {};
  // El día más reciente con algo registrado: normalmente ayer.
  const lastDay = Object.values(lastDates).sort().at(-1);
  const copy = useCopyMeals();
  const undo = useUndoCopy();
  const copiedIds = copy.data;
  const { reset: dismissCopy } = copy;

  useEffect(() => {
    if (!copiedIds) return;
    const timer = setTimeout(dismissCopy, UNDO_MS);
    return () => clearTimeout(timer);
  }, [copiedIds, dismissCopy]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.dayNav}>
        <Pressable
          onPress={() => setDate((d) => addDays(d, -1))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('diary.prevDay')}
        >
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Pressable
          onPress={() => setDate(today)}
          disabled={date === today}
          accessibilityRole="button"
          accessibilityHint={date === today ? undefined : t('diary.backToday')}
          style={styles.dayLabelBox}
        >
          <Text style={styles.dayLabel} accessibilityRole="header">
            {dayLabel(date, today)}
          </Text>
          {date !== today ? <Text style={styles.backToday}>{t('diary.backToday')}</Text> : null}
        </Pressable>
        <Pressable
          onPress={() => setDate((d) => addDays(d, 1))}
          disabled={date >= today}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('diary.nextDay')}
          accessibilityState={{ disabled: date >= today }}
        >
          <Ionicons name="chevron-forward" size={26} color={date >= today ? colors.border : colors.text} />
        </Pressable>
      </View>

      {day.isPending ? (
        <StateView kind="loading" />
      ) : day.isError ? (
        <StateView kind="error" message={t('diary.loadError')} onRetry={() => void day.refetch()} />
      ) : (
        // Solo se animan los cambios del día que se está viendo, no el cambio de día.
        <LayoutAnimationConfig key={date} skipEntering skipExiting>
          <ScrollView contentContainerStyle={styles.content}>
            <DailyTotalsCard totals={totals} targets={targets} fiber={fiberSummary(day.data)} />
            {day.data.length === 0 ? (
              <Text style={styles.emptyHint}>
                {t(date === today ? 'diary.emptyToday' : 'diary.emptyDay')}
              </Text>
            ) : null}
            {groups.map((g) => (
              <MealSection
                key={g.meal}
                group={g}
                date={date}
                copyFrom={lastDates[g.meal]}
                onCopy={(from) => copy.mutate({ from, to: date, meal: g.meal })}
                busy={copy.isPending}
              />
            ))}
            {lastDay ? (
              <Animated.View layout={reflow}>
                <Button
                  variant="secondary"
                  icon="copy-outline"
                  label={t('diary.copyDay', { day: dayShort(lastDay, today).toLowerCase() })}
                  onPress={() => copy.mutate({ from: lastDay, to: date })}
                  busy={copy.isPending}
                />
              </Animated.View>
            ) : null}
          </ScrollView>
        </LayoutAnimationConfig>
      )}

      {copiedIds || copy.isError || undo.isError ? (
        <Animated.View
          entering={toastEnter}
          exiting={toastExit}
          style={styles.snackbar}
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.snackbarText}>
            {copiedIds ? t('diary.copied', { n: copiedIds.length }) : t('diary.copyError')}
          </Text>
          {copiedIds ? (
            <Pressable
              onPress={() => undo.mutate(copiedIds, { onSuccess: dismissCopy })}
              disabled={undo.isPending}
              hitSlop={12}
              accessibilityRole="button"
            >
              <Text style={styles.snackbarAction}>{t('common.undo')}</Text>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
}

interface MealSectionProps {
  group: MealGroup;
  date: string;
  /** Último día anterior con esta comida registrada. */
  copyFrom?: string;
  onCopy: (from: string) => void;
  busy: boolean;
}

function MealSection({ group, date, copyFrom, onCopy, busy }: MealSectionProps) {
  const { t, int, dayInline, dayShort } = useI18n();
  const today = toDateKey(new Date());
  const styles = useStyles();
  const { colors } = useTheme();
  const add = () => router.push({ pathname: '/food-search', params: { meal: group.meal, date } });
  const label = t(`meal.${group.meal satisfies MealType}`);

  return (
    <Animated.View layout={reflow} style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{label}</Text>
        {group.entries.length > 0 ? <Text style={styles.sectionKcal}>{int(group.totals.kcal)} kcal</Text> : null}
        {copyFrom ? (
          <Pressable
            onPress={() => onCopy(copyFrom)}
            disabled={busy}
            hitSlop={8}
            style={({ pressed }) => [styles.copyButton, (pressed || busy) && styles.dimmed]}
            accessibilityRole="button"
            accessibilityLabel={t('diary.copyMeal', { meal: label.toLowerCase(), day: dayInline(copyFrom, today) })}
          >
            <Ionicons name="copy-outline" size={14} color={colors.primary} />
            <Text style={styles.copyText}>{dayShort(copyFrom, today)}</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={add}
          hitSlop={10}
          style={styles.addButton}
          accessibilityRole="button"
          accessibilityLabel={t('diary.addFoodTo', { meal: label.toLowerCase() })}
        >
          <Ionicons name="add" size={22} color={colors.onPrimary} />
        </Pressable>
      </View>
      {group.entries.map((e) => (
        <Animated.View key={e.id} entering={rowEnter} exiting={rowExit}>
          <EntryRow entry={e} />
        </Animated.View>
      ))}
    </Animated.View>
  );
}

function EntryRow({ entry }: { entry: MealEntry }) {
  const { t, num, int, amount, foodName } = useI18n();
  const { amount: qty, unit, grams, baseUnit = 'g', snapshot } = entry;
  const quick = isQuickEntry(entry);
  const base = `${num(grams)} ${baseUnit}`;
  // «100 g», «2 scoops (60 g)» o «1,5 raciones» (en una receta los gramos mezclan sólidos y líquidos).
  const quantity =
    !qty || !unit || unit === baseUnit ? base : snapshot ? amount(qty, unit) : `${amount(qty, unit)} (${base})`;
  const styles = useStyles();
  return (
    <Pressable
      onPress={() => router.push({ pathname: quick ? '/quick-add' : snapshot ? '/log-recipe' : '/add-food', params: { entryId: entry.id } })}
      style={({ pressed }) => [styles.entry, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityHint={t('diary.editHint')}
    >
      <View style={styles.entryInfo}>
        <Text style={styles.entryName} numberOfLines={1}>
          {foodName({ id: entry.foodId ?? '', name: entry.foodName || t('quick.name') })}
        </Text>
        <Text style={styles.entryMeta}>
          {quick ? '' : `${quantity} · `}
          {t('macro.p', { n: num(entry.proteinG) })} · {t('macro.c', { n: num(entry.carbsG) })} ·{' '}
          {t('macro.f', { n: num(entry.fatG) })}
        </Text>
      </View>
      <Text style={styles.entryKcal}>{int(entry.kcal)} kcal</Text>
    </Pressable>
  );
}

const useStyles = createStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  dayNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
  },
  dayLabelBox: { alignItems: 'center', flex: 1 },
  dayLabel: { color: colors.text, fontSize: 22, fontWeight: '700' },
  backToday: { color: colors.primary, fontSize: 12 },
  content: { padding: spacing(4), paddingTop: 0, gap: spacing(4), paddingBottom: spacing(24) },
  emptyHint: { color: colors.muted, textAlign: 'center' },
  section: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', padding: spacing(3), paddingLeft: spacing(4), gap: spacing(3) },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '700', flex: 1 },
  sectionKcal: { color: colors.muted, fontWeight: '600' },
  addButton: {
    backgroundColor: colors.primary,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(1),
    paddingVertical: spacing(1.5),
    paddingHorizontal: spacing(2.5),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
  },
  copyText: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  dimmed: { opacity: 0.6 },
  snackbar: {
    position: 'absolute',
    left: spacing(4),
    right: spacing(4),
    bottom: spacing(4),
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(4),
    padding: spacing(4),
    borderRadius: radius,
    backgroundColor: colors.text,
  },
  snackbarText: { flex: 1, color: colors.bg, fontWeight: '600' },
  snackbarAction: { color: colors.bg, fontWeight: '700', textDecorationLine: 'underline' },
  entry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(4),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  pressed: { backgroundColor: colors.bg },
  entryInfo: { flex: 1, gap: 2 },
  entryName: { color: colors.text },
  entryMeta: { color: colors.muted, fontSize: 12 },
  entryKcal: { color: colors.text, fontWeight: '600' },
}));
