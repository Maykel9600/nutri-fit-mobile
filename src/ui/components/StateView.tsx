import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/ui/theme';

interface Props {
  kind: 'loading' | 'empty' | 'error';
  message?: string;
  onRetry?: () => void;
  /** Integrado dentro de otra pantalla en lugar de ocuparla entera. */
  compact?: boolean;
  /** `top` para zonas bajo un buscador: el teclado no tapa el mensaje. */
  align?: 'center' | 'top';
}

export function StateView({ kind, message, onRetry, compact, align = 'center' }: Props) {
  const text =
    message ?? (kind === 'error' ? 'Algo salió mal.' : kind === 'empty' ? 'No hay datos todavía.' : undefined);

  return (
    <View
      style={[styles.container, !compact && styles.full, align === 'top' && styles.top]}
      accessibilityLiveRegion="polite"
    >
      {kind === 'loading' && <ActivityIndicator color={colors.primary} size="large" />}
      {text ? <Text style={[styles.text, kind === 'error' && styles.errorText]}>{text}</Text> : null}
      {kind === 'error' && onRetry ? (
        <Pressable onPress={onRetry} style={styles.retry} accessibilityRole="button">
          <Text style={styles.retryText}>Reintentar</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center', gap: spacing(3), padding: spacing(6) },
  full: { flex: 1, backgroundColor: colors.bg },
  top: { justifyContent: 'flex-start', paddingTop: spacing(10) },
  text: { color: colors.muted, textAlign: 'center' },
  errorText: { color: colors.danger },
  retry: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius,
    paddingVertical: spacing(2),
    paddingHorizontal: spacing(5),
  },
  retryText: { color: colors.primary, fontWeight: '600' },
});
