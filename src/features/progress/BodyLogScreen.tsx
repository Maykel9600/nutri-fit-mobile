import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { BODY_FIELDS, type BodyErrors, type BodyForm, type BodyLog, validateBodyForm } from '@/domain/body/body';
import { addDays, isDateKey, toDateKey } from '@/domain/diary/dates';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { useI18n } from '@/i18n/useI18n';
import { haptics } from '@/lib/haptics';
import { Button } from '@/ui/components/Button';
import { FormField } from '@/ui/components/FormField';
import { Notice } from '@/ui/components/Notice';
import { StateView } from '@/ui/components/StateView';
import { createStyles, spacing, useTheme } from '@/ui/theme';

import { useBodyLogs, useDeleteBodyLog, useSaveBodyLog } from './progressQueries';

/** Peso y medidas de un día (`?date`, hoy por defecto). */
export function BodyLogScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, day } = useI18n();
  const params = useLocalSearchParams<{ date?: string }>();
  const today = toDateKey(new Date());
  const [date, setDate] = useState(isDateKey(params.date) && params.date <= today ? params.date : today);
  const logs = useBodyLogs();

  if (logs.isPending) return <StateView kind="loading" />;
  if (logs.isError) return <StateView kind="error" message={t('progress.loadError')} onRetry={() => void logs.refetch()} />;
  const log = logs.data.find((l) => l.date === date);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.nav}>
        <Pressable onPress={() => setDate(addDays(date, -1))} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('diary.prevDay')}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.day} accessibilityLiveRegion="polite">
          {day(date, today)}
        </Text>
        <Pressable
          onPress={() => setDate(addDays(date, 1))}
          disabled={date >= today}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('diary.nextDay')}
          accessibilityState={{ disabled: date >= today }}
        >
          <Ionicons name="chevron-forward" size={26} color={date >= today ? colors.border : colors.text} />
        </Pressable>
      </View>
      <LogForm key={date} date={date} log={log} />
    </ScrollView>
  );
}

function LogForm({ date, log }: { date: string; log?: BodyLog }) {
  const styles = useStyles();
  const { t, m, input, decimal } = useI18n();
  const profileWeight = useProfileStore((s) => s.profile?.weightKg);
  const [form, setForm] = useState<BodyForm>(
    () => Object.fromEntries(BODY_FIELDS.map((f) => [f, log?.[f] ? input(log[f]) : ''])) as BodyForm,
  );
  const [errors, setErrors] = useState<BodyErrors>({});
  const save = useSaveBodyLog();
  const remove = useDeleteBodyLog();
  const busy = save.isPending || remove.isPending;

  const submit = () => {
    const result = validateBodyForm(form, decimal);
    if (!result.ok) return setErrors(result.errors);
    save.mutate(
      { date, ...result.values },
      {
        onSuccess: () => {
          haptics.tick();
          router.back();
        },
      },
    );
  };

  const onDelete = () =>
    Alert.alert(t('body.deleteTitle'), t('body.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => remove.mutate(date, { onSuccess: () => router.back() }) },
    ]);

  const field = (f: (typeof BODY_FIELDS)[number]) => {
    const error = errors[f];
    return (
      <FormField
        label={t(`body.${f}`)}
        unit={f === 'weightKg' ? 'kg' : 'cm'}
        value={form[f]}
        onChangeText={(v) => {
          setForm((s) => ({ ...s, [f]: v }));
          setErrors((s) => ({ ...s, [f]: undefined }));
        }}
        maxLength={5}
        placeholder={f === 'weightKg' && profileWeight ? input(profileWeight) : undefined}
        error={error && m(error)}
      />
    );
  };

  return (
    <>
      {field('weightKg')}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('body.measures')}</Text>
        <View style={styles.row}>
          <View style={styles.cell}>{field('waistCm')}</View>
          <View style={styles.cell}>{field('hipCm')}</View>
        </View>
        <View style={styles.row}>
          <View style={styles.cell}>{field('chestCm')}</View>
          <View style={styles.cell}>{field('armCm')}</View>
        </View>
        <View style={styles.row}>
          <View style={styles.cell}>{field('thighCm')}</View>
          <View style={styles.cell} />
        </View>
      </View>
      <Notice text={t('body.hint')} />
      {save.isError || remove.isError ? <Text style={styles.error}>{t('body.saveError')}</Text> : null}
      <Button label={t('common.save')} onPress={submit} busy={busy} />
      {log ? <Button variant="danger" icon="trash-outline" label={t('common.delete')} onPress={onDelete} disabled={busy} /> : null}
    </>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(5), paddingBottom: spacing(12) },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  day: { color: colors.text, fontSize: 18, fontWeight: '600' },
  section: { gap: spacing(3) },
  sectionTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  row: { flexDirection: 'row', gap: spacing(3) },
  cell: { flex: 1 },
  error: { color: colors.danger, textAlign: 'center' },
}));
