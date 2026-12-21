import { Text, TextInput, type TextInputProps, View } from 'react-native';

import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

/** Campo de formulario con etiqueta, unidad y error. Numérico por defecto; `keyboardType` lo cambia. */
type Props = TextInputProps & { label?: string; unit?: string; error?: string };

export function FormField({ label, unit, error, style, ...rest }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.inputRow, !!error && styles.inputError]}>
        <TextInput
          style={[styles.input, style]}
          keyboardType="decimal-pad"
          placeholderTextColor={colors.muted}
          accessibilityLabel={label}
          {...rest}
        />
        {unit ? <Text style={styles.unit}>{unit}</Text> : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  wrapper: { gap: spacing(1.5) },
  label: { color: colors.muted, fontSize: 13 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    paddingHorizontal: spacing(3),
  },
  inputError: { borderColor: colors.danger },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: spacing(3) },
  unit: { color: colors.muted, marginLeft: spacing(2) },
  error: { color: colors.danger, fontSize: 12 },
}));
