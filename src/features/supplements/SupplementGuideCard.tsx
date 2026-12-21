import { Text, View } from 'react-native';

import type { SupplementGuide } from '@/domain/supplements/supplements';
import { useI18n } from '@/i18n/useI18n';
import { createStyles, radius, spacing } from '@/ui/theme';

export function SupplementGuideCard({ guide, title }: { guide: SupplementGuide; title?: string }) {
  const styles = useStyles();
  const { t, m } = useI18n();
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title ?? t('supp.title')}</Text>
      <Text style={styles.disclaimer} accessibilityRole="alert">
        ℹ️ {m(guide.disclaimer)}
      </Text>
      {guide.notice ? <Text style={styles.notice}>{m(guide.notice)}</Text> : null}
      {guide.items.map((s) => (
        <View key={s.id} style={styles.item}>
          <View style={styles.nameRow}>
            <Text style={styles.name}>{m(s.name)}</Text>
            <Text style={[styles.evidence, s.evidence === 'high' && styles.evidenceHigh]}>{t(`supp.evidence.${s.evidence}`)}</Text>
          </View>
          <Text style={styles.dose}>{m(s.dose)}</Text>
          <Text style={styles.text}>🕒 {m(s.timing)}</Text>
          <Text style={styles.text}>{m(s.rationale)}</Text>
          {s.cautions.map((c) => (
            <Text key={c.key} style={styles.caution}>
              • {m(c)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  disclaimer: { color: colors.muted, fontSize: 12, backgroundColor: colors.bg, padding: spacing(3), borderRadius: radius },
  notice: { color: colors.warning, fontSize: 13 },
  item: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing(3), gap: spacing(1) },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing(2) },
  name: { color: colors.text, fontWeight: '700', flex: 1 },
  evidence: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  evidenceHigh: { color: colors.primary },
  dose: { color: colors.primary, fontWeight: '600' },
  text: { color: colors.muted, fontSize: 13 },
  caution: { color: colors.muted, fontSize: 12 },
}));
