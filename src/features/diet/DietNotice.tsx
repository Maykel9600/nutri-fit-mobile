import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';

import { useI18n } from '@/i18n/useI18n';
import { createStyles, spacing, useTheme } from '@/ui/theme';

/** Aviso siempre visible, sin competir con el contenido. */
export function DietNotice({ filters = false }: { filters?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.row}>
      <Ionicons name="information-circle-outline" size={16} color={colors.muted} />
      <Text style={styles.text}>
        {t('diet.notice')}
        {filters ? ` ${t('diet.allergyNotice')}` : ''}
      </Text>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  row: { flexDirection: 'row', gap: spacing(2) },
  text: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 17 },
}));
