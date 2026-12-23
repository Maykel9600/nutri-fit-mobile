import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { toDateKey } from '@/domain/diary/dates';
import { canFast, type Fast, FAST_HOURS, FAST_MAX_HOURS, fastProgress, formatDuration } from '@/domain/fasting/fasting';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { useI18n } from '@/i18n/useI18n';
import { haptics } from '@/lib/haptics';
import { useNow } from '@/lib/useNow';
import { Button } from '@/ui/components/Button';
import { Notice } from '@/ui/components/Notice';
import { ProgressRing } from '@/ui/components/ProgressRing';
import { Segmented } from '@/ui/components/Segmented';
import { StateView } from '@/ui/components/StateView';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

import { useActiveFast, useEndedFasts, useFastAction } from './fastingQueries';

const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export function FastingScreen() {
  const styles = useStyles();
  const { t } = useI18n();
  const profile = useProfileStore((s) => s.profile);
  const active = useActiveFast();
  const action = useFastAction();
  const [hours, setHours] = useState<string>(String(FAST_HOURS[0]));

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.centerText}>{t('fast.needProfile')}</Text>
        <Button label={t('diet.goProfile')} onPress={() => router.dismissTo('/profile')} />
      </View>
    );
  }
  if (!canFast(profile.age)) {
    return (
      <View style={styles.center}>
        <Text style={styles.centerText}>{t('fast.minor')}</Text>
      </View>
    );
  }
  if (active.isPending) return <StateView kind="loading" />;
  if (active.isError) return <StateView kind="error" onRetry={() => void active.refetch()} />;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {active.data ? (
        <ActiveFast fast={active.data} />
      ) : (
        <>
          <Text style={styles.intro}>{t('fast.intro')}</Text>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('fast.goal')}</Text>
            <Segmented
              options={FAST_HOURS.map((h) => ({ value: String(h), label: t('fast.hours', { n: h }) }))}
              value={hours}
              onChange={setHours}
              accessibilityLabel={t('fast.goal')}
            />
          </View>
          <Button
            icon="play"
            label={t('fast.start')}
            busy={action.isPending}
            onPress={() => {
              haptics.tick();
              action.mutate((r) => r.start(new Date().toISOString(), Number(hours)));
            }}
          />
          {action.isError ? <Text style={styles.error}>{t('fast.error')}</Text> : null}
        </>
      )}
      <Notice tone="warning" text={t('fast.notice')} />
      <History />
    </ScrollView>
  );
}

function ActiveFast({ fast }: { fast: Fast }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, dayInline } = useI18n();
  const now = useNow(15_000);
  const action = useFastAction();
  const p = fastProgress(fast, now);
  const today = toDateKey(now);
  const start = new Date(fast.startedAt);

  const shift = (minutes: number) => {
    const next = Math.min(now.getTime(), start.getTime() + minutes * 60_000);
    action.mutate((r) => r.setStart(fast.id, new Date(next).toISOString()));
  };

  return (
    <View style={styles.active}>
      <ProgressRing ratio={p.ratio} color={p.tooLong ? colors.warning : colors.primary} size={220} strokeWidth={16}>
        <Text style={styles.time} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
          {formatDuration(p.minutes)}
        </Text>
        <Text style={styles.muted} maxFontSizeMultiplier={1.2}>
          {t('today.fastingGoal', { n: fast.targetHours })}
        </Text>
      </ProgressRing>
      <View style={styles.lines}>
        <Text style={styles.line}>{t('fast.since', { day: dayInline(toDateKey(start), today), time: clock(start) })}</Text>
        {!p.reached ? (
          <Text style={styles.line}>{t('fast.until', { day: dayInline(toDateKey(p.endsAt), today), time: clock(p.endsAt) })}</Text>
        ) : !p.tooLong ? (
          <Text style={styles.reached}>{t('fast.reached')}</Text>
        ) : null}
      </View>
      {p.tooLong ? <Notice tone="warning" text={t('fast.tooLong', { n: FAST_MAX_HOURS })} /> : null}
      <View style={styles.buttons}>
        <View style={styles.flex}>
          <Button variant="secondary" label={t('fast.earlier')} onPress={() => shift(-30)} disabled={action.isPending} />
        </View>
        <View style={styles.flex}>
          <Button variant="secondary" label={t('fast.later')} onPress={() => shift(30)} disabled={action.isPending || p.minutes < 1} />
        </View>
      </View>
      <View style={styles.stretch}>
        <Button
          icon="stop"
          label={t('fast.end')}
          onPress={() => {
            if (p.reached) haptics.success();
            action.mutate((r) => r.end(fast.id, new Date().toISOString()));
          }}
          disabled={action.isPending}
        />
        <Button variant="danger" label={t('fast.discard')} onPress={() => confirmDelete(t, () => action.mutate((r) => r.remove(fast.id)))} />
      </View>
      {action.isError ? <Text style={styles.error}>{t('fast.error')}</Text> : null}
    </View>
  );
}

function confirmDelete(t: ReturnType<typeof useI18n>['t'], onConfirm: () => void) {
  Alert.alert(t('fast.deleteTitle'), undefined, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.delete'), style: 'destructive', onPress: onConfirm },
  ]);
}

function History() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, day } = useI18n();
  const ended = useEndedFasts();
  const action = useFastAction();
  const now = new Date();
  if (!ended.data?.length) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {t('fast.history')}
      </Text>
      {ended.data.map((f) => {
        const p = fastProgress(f, now);
        const label = day(toDateKey(new Date(f.startedAt)), toDateKey(now));
        return (
          <View key={f.id} style={styles.row}>
            <Text style={[styles.rowText, styles.flex]}>{label}</Text>
            <Text style={styles.value}>
              {formatDuration(p.minutes)} / {t('fast.hours', { n: f.targetHours })}
            </Text>
            <Pressable
              onPress={() => confirmDelete(t, () => action.mutate((r) => r.remove(f.id)))}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={t('common.removeName', { name: label })}
            >
              <Ionicons name="trash-outline" size={18} color={colors.muted} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(5), paddingBottom: spacing(12) },
  center: { flex: 1, justifyContent: 'center', gap: spacing(5), padding: spacing(6), backgroundColor: colors.bg },
  centerText: { color: colors.muted, textAlign: 'center', fontSize: 16, lineHeight: 23 },
  intro: { color: colors.text, fontSize: 16, lineHeight: 23 },
  section: { gap: spacing(3) },
  sectionTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  active: { alignItems: 'center', gap: spacing(4) },
  time: { color: colors.text, fontSize: 32, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 14 },
  lines: { alignItems: 'center', gap: spacing(1) },
  line: { color: colors.text, fontSize: 15 },
  reached: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  buttons: { flexDirection: 'row', gap: spacing(3) },
  stretch: { alignSelf: 'stretch', gap: spacing(1) },
  flex: { flex: 1 },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(2),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    minHeight: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  rowText: { color: colors.text, fontSize: 15 },
  value: { color: colors.muted, fontVariant: ['tabular-nums'] },
  error: { color: colors.danger, textAlign: 'center' },
}));
