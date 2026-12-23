import Ionicons from '@expo/vector-icons/Ionicons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import { type Backup, BackupError, backupRepository, summarizeBackup } from '@/data/backup/backupRepository';
import { EXPORT_KINDS, type ExportKind } from '@/data/repositories/exportRepository';
import { isDateKey, toDateKey } from '@/domain/diary/dates';
import { formatClock } from '@/domain/workouts/routines';
import { useProfileStore } from '@/features/profile/useProfileStore';
import { getI18n, LOCALES } from '@/i18n/i18n';
import { useI18n } from '@/i18n/useI18n';
import { APP_VERSION } from '@/lib/env';
import { useSettings } from '@/state/settings';
import { REST_OPTIONS, settingsSchema, THEME_MODES } from '@/state/settingsSchema';
import { Button } from '@/ui/components/Button';
import { Segmented } from '@/ui/components/Segmented';
import { ACCENTS, createStyles, getColors, radius, spacing, useTheme } from '@/ui/theme';

import { shareCsv } from './csvFile';
import { canShare, pickBackup, saveBackupToFolder, shareBackup } from './backupFile';

const LANGUAGE_NAMES = { es: 'Español', en: 'English' } as const;

export function SettingsScreen() {
  const styles = useStyles();
  const { scheme } = useTheme();
  const { t } = useI18n();
  const { locale, theme, accent, restSec, update } = useSettings();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings.language')}</Text>
        <Segmented
          options={LOCALES.map((l) => ({ value: l, label: LANGUAGE_NAMES[l] }))}
          value={locale}
          onChange={(v) => update({ locale: v })}
          accessibilityLabel={t('settings.language')}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings.theme')}</Text>
        <Segmented
          options={THEME_MODES.map((v) => ({ value: v, label: t(`settings.theme.${v}`) }))}
          value={theme}
          onChange={(v) => update({ theme: v })}
          accessibilityLabel={t('settings.theme')}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('settings.accent')}</Text>
        <View style={styles.accents} accessibilityRole="radiogroup" accessibilityLabel={t('settings.accent')}>
          {ACCENTS.map((a) => {
            const c = getColors(scheme, a);
            const selected = a === accent;
            return (
              <Pressable
                key={a}
                onPress={() => update({ accent: a })}
                style={styles.accent}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={t(`settings.accent.${a}`)}
              >
                <View style={[styles.swatch, { backgroundColor: c.primary }, selected && styles.swatchSelected]}>
                  {selected ? <Ionicons name="checkmark" size={22} color={c.onPrimary} /> : null}
                </View>
                <Text style={selected ? styles.accentSelected : styles.muted}>{t(`settings.accent.${a}`)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('rest.setting')}</Text>
        <Segmented
          options={REST_OPTIONS.map((s) => ({ value: String(s), label: s === 0 ? t('rest.off') : formatClock(s) }))}
          value={String(restSec)}
          onChange={(v) => update({ restSec: REST_OPTIONS.find((s) => String(s) === v) })}
          accessibilityLabel={t('rest.setting')}
        />
        <Text style={styles.muted}>{t('rest.settingHint')}</Text>
      </View>

      <BackupSection />
      <CsvSection />

      <View style={styles.footer}>
        <Text style={styles.muted}>{t('settings.version', { version: APP_VERSION })}</Text>
        <Text style={[styles.muted, styles.centered]}>{t('settings.disclaimer')}</Text>
      </View>
    </ScrollView>
  );
}

function CsvSection() {
  const styles = useStyles();
  const i18n = useI18n();
  const { t } = i18n;
  const exporting = useMutation({
    mutationFn: async (kind: ExportKind) => {
      if (!(await canShare())) return Alert.alert(t('settings.exportError'), t('settings.shareUnavailable'));
      if (!(await shareCsv(kind, i18n))) Alert.alert(t('csv.empty'));
    },
    onError: () => Alert.alert(t('settings.exportError'), t('common.tryAgain')),
  });
  const LABELS = { diary: t('csv.diary'), workouts: t('csv.workouts'), body: t('csv.body.button') };
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{t('csv.title')}</Text>
      <Text style={styles.muted}>{t('csv.body')}</Text>
      {EXPORT_KINDS.map((kind) => (
        <Button
          key={kind}
          variant="secondary"
          icon="document-text-outline"
          label={LABELS[kind]}
          onPress={() => exporting.mutate(kind)}
          disabled={exporting.isPending}
          busy={exporting.isPending && exporting.variables === kind}
        />
      ))}
    </View>
  );
}

function BackupSection() {
  const styles = useStyles();
  const { t, day } = useI18n();
  const queryClient = useQueryClient();
  const loadProfile = useProfileStore((s) => s.load);

  const exporting = useMutation({
    mutationFn: async (target: 'share' | 'folder') => {
      const { locale, theme, accent, restSec } = useSettings.getState();
      const settings = { locale, theme, accent, restSec };
      if (target === 'folder') {
        if (await saveBackupToFolder(settings)) Alert.alert(t('settings.exportSaved'));
        return;
      }
      if (!(await canShare())) {
        Alert.alert(t('settings.exportError'), t('settings.shareUnavailable'));
        return;
      }
      await shareBackup(settings);
    },
    onError: () => Alert.alert(t('settings.exportError'), t('common.tryAgain')),
  });

  const onExport = () => {
    if (Platform.OS !== 'android') return exporting.mutate('share');
    Alert.alert(t('settings.export'), t('settings.exportWhere'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.exportShare'), onPress: () => exporting.mutate('share') },
      { text: t('settings.exportFolder'), onPress: () => exporting.mutate('folder') },
    ]);
  };

  const onImportError = (error: unknown) =>
    Alert.alert(
      t('settings.importError'),
      error instanceof BackupError ? t(`settings.importError.${error.code}`) : t('common.tryAgain'),
    );

  const restoring = useMutation({
    mutationFn: async (backup: Backup) => {
      await backupRepository.restore(backup);
      await Promise.all([queryClient.resetQueries(), loadProfile()]);
      const settings = settingsSchema.partial().safeParse(backup.settings);
      if (settings.success) useSettings.getState().update(settings.data);
    },
    // El idioma puede acabar de cambiar con la copia: se usa el actual.
    onSuccess: () => Alert.alert(getI18n(useSettings.getState().locale).t('settings.importDone')),
    onError: onImportError,
  });

  const picking = useMutation({
    mutationFn: pickBackup,
    onSuccess: (backup) => {
      if (!backup) return;
      const key = backup.exportedAt.slice(0, 10);
      const date = isDateKey(key) ? day(key, toDateKey(new Date())).toLowerCase() : key;
      Alert.alert(t('settings.importTitle'), t('settings.importBody', { date, ...summarizeBackup(backup) }), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('settings.importConfirm'), style: 'destructive', onPress: () => restoring.mutate(backup) },
      ]);
    },
    onError: onImportError,
  });

  const busy = exporting.isPending || picking.isPending || restoring.isPending;

  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>{t('settings.data')}</Text>
      <Text style={styles.muted}>{t('settings.dataBody')}</Text>
      <Button
        variant="secondary"
        icon="share-outline"
        label={t('settings.export')}
        onPress={onExport}
        disabled={busy}
        busy={exporting.isPending}
      />
      <Button
        variant="secondary"
        icon="download-outline"
        label={t('settings.import')}
        onPress={() => picking.mutate()}
        disabled={busy}
        busy={picking.isPending || restoring.isPending}
      />
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing(4), gap: spacing(6), paddingBottom: spacing(12) },
  section: { gap: spacing(3) },
  sectionTitle: { color: colors.text, fontWeight: '600', fontSize: 16 },
  accents: { flexDirection: 'row', justifyContent: 'space-between' },
  accent: { alignItems: 'center', gap: spacing(1.5), flex: 1 },
  swatch: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  swatchSelected: { borderWidth: 3, borderColor: colors.text },
  accentSelected: { color: colors.text, fontSize: 13, fontWeight: '600' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  footer: { alignItems: 'center', gap: spacing(2) },
  muted: { color: colors.muted, fontSize: 13 },
  centered: { textAlign: 'center' },
}));
