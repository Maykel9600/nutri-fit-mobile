import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { createStyles, radius, spacing } from '@/ui/theme';

/** Huecos con la forma de los resultados: la lista no salta cuando llegan. */
export function FoodRowsSkeleton({ label }: { label: string }) {
  const styles = useStyles();
  const pulse = useSharedValue(1);

  useEffect(() => {
    pulse.set(withRepeat(withTiming(0.5, { duration: 800 }), -1, true));
  }, [pulse]);

  const animated = useAnimatedStyle(() => ({ opacity: pulse.get() }));
  return (
    <Animated.View
      style={[styles.list, animated]}
      accessible
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
    >
      {[0.7, 0.5, 0.8, 0.6, 0.7].map((width, i) => (
        <View key={i} style={styles.row}>
          <View style={styles.thumb} />
          <View style={styles.info}>
            <View style={[styles.line, { width: `${width * 100}%` }]} />
            <View style={[styles.line, styles.thin, { width: '55%' }]} />
            <View style={[styles.line, styles.thin, { width: '35%' }]} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const useStyles = createStyles((colors) => ({
  list: { padding: spacing(4), paddingTop: spacing(2), gap: spacing(2) },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(3),
    padding: spacing(3),
    backgroundColor: colors.card,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
  },
  thumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: colors.border },
  info: { flex: 1, gap: spacing(2) },
  line: { height: 12, borderRadius: 6, backgroundColor: colors.border },
  thin: { height: 9 },
}));
