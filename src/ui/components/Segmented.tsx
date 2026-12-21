import { Pressable, Text, View } from 'react-native';

import { createStyles, radius, spacing } from '@/ui/theme';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

interface Props<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
  vertical?: boolean;
}

export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel, vertical }: Props<T>) {
  const styles = useStyles();
  return (
    <View
      style={[styles.group, vertical && styles.vertical]}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            style={[styles.item, vertical && styles.itemVertical, selected && styles.itemSelected]}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityHint={o.hint}
          >
            <Text style={[styles.label, selected && styles.labelSelected]}>{o.label}</Text>
            {vertical && o.hint ? <Text style={styles.hint}>{o.hint}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  group: { flexDirection: 'row', gap: spacing(2) },
  vertical: { flexDirection: 'column' },
  item: {
    flex: 1,
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(3),
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
  },
  itemVertical: { alignItems: 'flex-start' },
  itemSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  label: { color: colors.muted, fontWeight: '600' },
  labelSelected: { color: colors.text },
  hint: { color: colors.muted, fontSize: 12, marginTop: 2 },
}));
