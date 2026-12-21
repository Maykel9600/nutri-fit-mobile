import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, type PressableProps, Text } from 'react-native';

import { createStyles, radius, spacing, useTheme } from '@/ui/theme';

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: ComponentProps<typeof Ionicons>['name'];
  busy?: boolean;
}

export function Button({ label, variant = 'primary', icon, busy, disabled, ...rest }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const color = { primary: colors.onPrimary, secondary: colors.primary, danger: colors.danger }[variant];
  const inactive = disabled || busy;

  return (
    <Pressable
      disabled={inactive}
      style={({ pressed }) => [styles.base, styles[variant], (pressed || inactive) && styles.dimmed]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!busy }}
      {...rest}
    >
      {busy ? <ActivityIndicator size="small" color={color} /> : null}
      {icon && !busy ? <Ionicons name={icon} size={18} color={color} /> : null}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = createStyles((colors) => ({
  base: {
    flexDirection: 'row',
    gap: spacing(2),
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius,
    paddingVertical: spacing(3.5),
    paddingHorizontal: spacing(4),
  },
  primary: { backgroundColor: colors.primary },
  secondary: { borderWidth: 1, borderColor: colors.primary },
  danger: {},
  dimmed: { opacity: 0.6 },
  label: { fontWeight: '700', fontSize: 16, flexShrink: 1, textAlign: 'center' },
}));
