import Ionicons from '@expo/vector-icons/Ionicons';
import { Text, View } from 'react-native';

import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

/** Aviso: `info` acompaña sin competir con el contenido; `warning` pide atención. */
export function Notice({ text, tone = 'info' }: { text: string; tone?: 'info' | 'warning' }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const warning = tone === 'warning';
  return (
    <View style={[styles.row, warning && styles.warning]}>
      <Ionicons
        name={warning ? 'alert-circle-outline' : 'information-circle-outline'}
        size={warning ? 20 : 16}
        color={warning ? colors.warning : colors.muted}
      />
      <Text style={[styles.text, warning && styles.warningText]}>{text}</Text>
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  row: { flexDirection: 'row', gap: spacing(2) },
  warning: { backgroundColor: colors.warningSoft, borderRadius: radius, padding: spacing(3) },
  text: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 17 },
  warningText: { color: colors.warning, fontSize: 14, lineHeight: 20 },
}));
