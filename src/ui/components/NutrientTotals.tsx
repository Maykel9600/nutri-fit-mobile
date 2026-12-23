import { Text, View } from 'react-native';

import type { PortionNutrients } from '@/domain/foods/portion';
import { useI18n } from '@/i18n/useI18n';
import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

interface Props {
  nutrients: PortionNutrients;
  title?: string;
}

/** Calorías y macros de una cantidad; se anuncia al cambiar. */
export function NutrientTotals({ nutrients, title }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t, num, int } = useI18n();
  const macros = [
    { label: t('macro.protein'), value: nutrients.proteinG, color: colors.protein },
    { label: t('macro.carbsShort'), value: nutrients.carbsG, color: colors.carbs },
    { label: t('macro.fat'), value: nutrients.fatG, color: colors.fat },
  ];

  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <View style={styles.row}>
        <View style={styles.kcalBox}>
          <Text style={styles.kcal}>{int(nutrients.kcal)}</Text>
          <Text style={styles.label}>kcal</Text>
        </View>
        {macros.map((m) => (
          <View key={m.label} style={styles.macro}>
            <Text style={[styles.value, { color: m.color }]}>{num(m.value)} g</Text>
            <Text style={styles.label}>{m.label}</Text>
          </View>
        ))}
      </View>
      {nutrients.fiberG !== undefined ? (
        <Text style={styles.label}>
          {t('macro.fiber')}: {num(nutrients.fiberG)} g
        </Text>
      ) : null}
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
    gap: spacing(2),
  },
  title: { color: colors.muted, fontWeight: '600', fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing(2) },
  kcalBox: { flex: 1.2, alignItems: 'center' },
  kcal: { color: colors.primary, fontSize: 28, fontWeight: '700' },
  label: { color: colors.muted, fontSize: 13 },
  macro: { flex: 1, alignItems: 'center', gap: 2 },
  value: { fontWeight: '700', fontSize: 16 },
}));
