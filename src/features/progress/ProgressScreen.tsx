import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  BODY_FIELDS,
  EXPENDITURE_NEEDS,
  type BodyField,
  type BodyLog,
  type CheckIn,
  type Expenditure,
  parseGoalWeight,
  pointsOf,
  weeksToGoal,
} from '@/domain/body/body';
import { addDays } from '@/domain/diary/dates';
import { formulaTdee } from '@/domain/nutrition/calculations';
import type { UserProfile } from '@/domain/nutrition/types';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { useI18n } from '@/i18n/useI18n';
import { haptics } from '@/lib/haptics';
import { Button } from '@/ui/components/Button';
import { FormField } from '@/ui/components/FormField';
import { Notice } from '@/ui/components/Notice';
import { Segmented } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { TrendChart } from '@/ui/components/TrendChart';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { useCheckIn, useWeightTrend } from './progressQueries';
import { signed } from './signed';

type Range = '30' | '90' | 'all';
const RANGES: readonly Range[] = ['30', '90', 'all'];
const MEASURES = BODY_FIELDS.filter((f): f is Exclude<BodyField, 'weightKg'> => f !== 'weightKg');

const openLog = (date?: string) => router.push({ pathname: '/body-log', params: date ? { date } : {} });

export function ProgressScreen() {
  const styles = useStyles();
  const { t, m } = useI18n();
  const { logs, current, rate } = useWeightTrend();
  const { profile, expenditure, proposal, warnings } = useCheckIn();

  if (logs.isPending) return <StateView kind="loading" />;
  if (logs.isError) return <StateView kind="error" message={t('progress.loadError')} onRetry={() => void logs.refetch()} />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {warnings.map((w) => (
        <Notice key={w.key} tone="warning" text={m(w)} />
      ))}
      <WeightCard goal={profile && profile.age >= 18 ? profile.goalWeightKg : undefined} />
      <Button icon="add" label={t('progress.log')} onPress={() => openLog()} />
      {proposal ? <CheckInCard key={`${proposal.after.kcal}-${proposal.profile.weightKg}`} proposal={proposal} /> : null}
      {profile && expenditure ? <ExpenditureCard profile={profile} expenditure={expenditure} /> : null}
      {profile && profile.age >= 18 ? <GoalCard profile={profile} current={current} rate={rate} /> : null}
      <MeasuresCard logs={logs.data} />
      <HistoryCard logs={logs.data} />
    </ScrollView>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function WeightCard({ goal }: { goal?: number }) {
  const styles = useStyles();
  const { t, num, dayShort, day } = useI18n();
  const { points, line, current, rate, today } = useWeightTrend();
  const [range, setRange] = useState<Range>('30');
  const [selected, setSelected] = useState<string>();

  const from = range === 'all' ? '' : addDays(today, -Number(range));
  const visible = useMemo(() => points.filter((p) => p.date >= from), [points, from]);
  const visibleTrend = useMemo(() => line.filter((p) => p.date >= from), [line, from]);

  if (current === undefined) {
    return (
      <Card title={t('body.weightKg')}>
        <Text style={styles.muted}>{t('progress.empty')}</Text>
      </Card>
    );
  }

  const point = visible.find((p) => p.date === selected);
  const pointTrend = visibleTrend.find((p) => p.date === selected);

  return (
    <Card title={t('body.weightKg')}>
      <View>
        <Text style={styles.big}>
          {num(current)} <Text style={styles.unit}>kg · {t('progress.trend').toLowerCase()}</Text>
        </Text>
        <Text style={styles.muted}>{rate === undefined ? t('progress.noRate') : t('progress.rate', { rate: signed(rate, num) })}</Text>
      </View>
      <Segmented
        options={RANGES.map((r) => ({ value: r, label: t(`progress.range.${r}`) }))}
        value={range}
        onChange={setRange}
        accessibilityLabel={t('nav.progress')}
      />
      {visible.length > 0 ? (
        <>
          <TrendChart
            points={visible}
            trend={visibleTrend}
            goal={goal}
            selected={point?.date}
            onSelect={setSelected}
            format={(v) => num(v)}
            formatDate={(d) => dayShort(d, today)}
            legend={{ points: t('progress.measured'), trend: t('progress.trend'), goal: t('progress.goalKey') }}
            accessibilityLabel={t('progress.a11y.chart', {
              from: dayShort(visible[0].date, today),
              to: dayShort(visible.at(-1)!.date, today),
              n: `${num(current)} kg`,
            })}
          />
          <Text style={styles.muted} accessibilityLiveRegion="polite">
            {point && pointTrend
              ? `${day(point.date, today)}: ${num(point.value)} kg · ${t('progress.pointTrend', { n: `${num(pointTrend.value)} kg` })}`
              : t('progress.chartHint')}
          </Text>
        </>
      ) : (
        <Text style={styles.muted}>{t('progress.rangeEmpty')}</Text>
      )}
    </Card>
  );
}

function CheckInCard({ proposal }: { proposal: CheckIn }) {
  const styles = useStyles();
  const { t, num } = useI18n();
  const profile = useProfileStore((s) => s.profile);
  const save = useProfileStore((s) => s.save);
  const [busy, setBusy] = useState(false);
  const { before, after } = proposal;

  const apply = async () => {
    setBusy(true);
    try {
      await save(proposal.profile);
      haptics.success();
      Alert.alert(t('progress.checkIn.done'));
    } catch {
      Alert.alert(t('common.saveError'), t('common.tryAgain'));
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, styles.highlight]}>
      <Text style={styles.cardTitle} accessibilityRole="header">
        {t('progress.checkIn')}
      </Text>
      <Text style={styles.text}>
        {after.kcal === before.kcal
          ? t('progress.checkIn.same', { before: num(profile?.weightKg ?? 0), after: num(proposal.profile.weightKg) })
          : t('progress.checkIn.body', { before: before.kcal, after: after.kcal })}
      </Text>
      <Text style={styles.muted}>{t('progress.checkIn.macros', { p: after.proteinG, c: after.carbsG, f: after.fatG })}</Text>
      <Button label={t('progress.checkIn.apply')} onPress={() => void apply()} busy={busy} />
    </View>
  );
}

function ExpenditureCard({ profile, expenditure: e }: { profile: UserProfile; expenditure: Expenditure }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  const formula = Math.round(formulaTdee(profile));

  if (e.kind === 'collecting') {
    const needs = [
      { done: e.weighIns >= EXPENDITURE_NEEDS.weighIns, text: t('progress.expenditure.weighIns', { n: e.weighIns, total: EXPENDITURE_NEEDS.weighIns }) },
      { done: e.days >= EXPENDITURE_NEEDS.days, text: t('progress.expenditure.days', { n: e.days, total: EXPENDITURE_NEEDS.days }) },
      { done: e.loggedDays >= e.neededLogged, text: t('progress.expenditure.logged', { n: e.loggedDays, total: e.neededLogged }) },
    ];
    return (
      <Card title={t('progress.expenditure')}>
        <Text style={styles.text}>{t('progress.expenditure.intro')}</Text>
        <Text style={styles.muted}>{t('progress.expenditure.collecting')}</Text>
        {needs.map((n) => (
          <View key={n.text} style={styles.need}>
            <Ionicons name={n.done ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={n.done ? colors.primary : colors.muted} />
            <Text style={styles.text}>{n.text}</Text>
          </View>
        ))}
        {profile.measuredTdee ? <Text style={styles.muted}>{t('progress.expenditure.inUse', { n: profile.measuredTdee })}</Text> : null}
      </Card>
    );
  }

  return (
    <Card title={t('progress.expenditure')}>
      {e.kind === 'ready' ? (
        <>
          <Text style={styles.big}>{t('progress.expenditure.kcal', { n: e.kcal })}</Text>
          <Text style={styles.muted}>{t('progress.expenditure.margin', { n: e.margin, days: e.days })}</Text>
        </>
      ) : (
        <Text style={styles.text}>{t(`progress.expenditure.${e.kind}`)}</Text>
      )}
      <Text style={styles.muted}>{t('progress.expenditure.formula', { n: formula })}</Text>
      {e.kind === 'ready' ? <Notice text={t('progress.expenditure.note')} /> : null}
    </Card>
  );
}

function GoalCard({ profile, current, rate }: { profile: UserProfile; current?: number; rate?: number }) {
  const styles = useStyles();
  const { t, m, num, input, decimal } = useI18n();
  const save = useProfileStore((s) => s.save);
  const saved = profile.goalWeightKg;
  const [text, setText] = useState(saved ? input(saved) : '');
  const [error, setError] = useState<string>();

  const result = parseGoalWeight(text, profile.heightCm, decimal);
  const dirty = !result.ok || result.value !== saved;
  const submit = async () => {
    if (!result.ok) return setError(m(result.error));
    setError(undefined);
    try {
      await save({ ...profile, goalWeightKg: result.value });
      haptics.tick();
    } catch {
      setError(t('body.saveError'));
    }
  };

  let status = t('progress.goal.optional');
  if (saved && current !== undefined) {
    const left = num(Math.abs(saved - current));
    const weeks = weeksToGoal(current, saved, rate);
    status =
      weeks === 0
        ? t('progress.goal.reached')
        : weeks === undefined
          ? t('progress.goal.left', { left })
          : t('progress.goal.weeks', { left, n: weeks });
  }

  return (
    <Card title={t('progress.goal')}>
      <FormField
        unit="kg"
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(undefined);
        }}
        maxLength={5}
        error={error}
        accessibilityLabel={t('progress.goal')}
        onSubmitEditing={() => void submit()}
        returnKeyType="done"
      />
      <Text style={styles.muted}>{status}</Text>
      {dirty ? <Button variant="secondary" label={t('common.save')} onPress={() => void submit()} /> : null}
    </Card>
  );
}

function MeasuresCard({ logs }: { logs: readonly BodyLog[] }) {
  const styles = useStyles();
  const { t, num, dayShort } = useI18n();
  const { today } = useWeightTrend();
  const rows = MEASURES.flatMap((field) => {
    const points = pointsOf(logs, field);
    const last = points.at(-1);
    return last ? [{ field, first: points[0], last }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <Card title={t('progress.measures')}>
      {rows.map(({ field, first, last }) => {
        const change = Math.round((last.value - first.value) * 10) / 10;
        return (
          <View key={field} style={styles.row}>
            <Text style={[styles.text, styles.flex]}>{t(`body.${field}`)}</Text>
            <View style={styles.right}>
              <Text style={styles.value}>{t('common.cm', { n: last.value })}</Text>
              {first.date !== last.date ? (
                <Text style={styles.muted}>
                  {t('progress.measures.change', {
                    sign: change > 0 ? '+' : change < 0 ? '−' : '',
                    n: num(Math.abs(change)),
                    day: dayShort(first.date, today).toLowerCase(),
                  })}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function HistoryCard({ logs }: { logs: readonly BodyLog[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, day } = useI18n();
  const { today } = useWeightTrend();
  if (logs.length === 0) return null;
  return (
    <Card title={t('progress.history')}>
      {logs
        .slice(-10)
        .reverse()
        .map((l) => {
          const measures = MEASURES.filter((f) => l[f] !== undefined).length;
          return (
            <Pressable key={l.date} onPress={() => openLog(l.date)} style={styles.row} accessibilityRole="button">
              <Text style={[styles.text, styles.flex]}>{day(l.date, today)}</Text>
              <Text style={styles.value}>
                {[l.weightKg ? t('common.kg', { n: l.weightKg }) : '', measures ? `${t('progress.measures')}: ${measures}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          );
        })}
    </Card>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(4), paddingBottom: spacing(12) },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  highlight: { borderColor: colors.primary },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  big: { color: colors.text, fontSize: 28, fontWeight: '700' },
  unit: { color: colors.muted, fontSize: 15, fontWeight: '400' },
  text: { color: colors.text, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  need: { flexDirection: 'row', alignItems: 'center', gap: spacing(2) },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing(2),
  },
  flex: { flex: 1 },
  right: { alignItems: 'flex-end', gap: 2 },
  value: { color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
}));
