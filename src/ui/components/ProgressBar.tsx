import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { timing } from '@/ui/motion';
import { createStyles } from '@/ui/theme';

interface Props {
  /** 0–1. */
  ratio: number;
  color: string;
  height: number;
  /** Crece desde cero al aparecer; si no, solo se animan los cambios. */
  growOnMount?: boolean;
}

/** La barra se desplaza dentro de su carril (no cambia de ancho): no recalcula el layout. */
export function ProgressBar({ ratio, color, height, growOnMount = false }: Props) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(growOnMount ? 0 : ratio);

  useEffect(() => {
    progress.set(withTiming(ratio, timing.progress));
  }, [progress, ratio]);

  const animated = useAnimatedStyle(() => ({
    opacity: width > 0 ? 1 : 0,
    transform: [{ translateX: (progress.get() - 1) * width }],
  }));

  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color }, animated]} />
    </View>
  );
}

const useStyles = createStyles((colors) => ({
  track: { backgroundColor: colors.border, overflow: 'hidden' },
}));
