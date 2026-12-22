import { type ReactNode, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { timing } from '@/ui/motion';
import { useTheme } from '@/ui/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface Props {
  /** 0–1. */
  ratio: number;
  color: string;
  size: number;
  strokeWidth: number;
  children?: ReactNode;
}

/** Anillo de progreso: se dibuja al aparecer y después acompaña los cambios. */
export function ProgressRing({ ratio, color, size, strokeWidth, children }: Props) {
  const { colors } = useTheme();
  const r = (size - strokeWidth) / 2;
  const length = 2 * Math.PI * r;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(ratio, { ...timing.progress, duration: 800 }));
  }, [progress, ratio]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - progress.get()),
    // Con extremos redondeados, un arco vacío se vería como un punto.
    strokeOpacity: progress.get() > 0.002 ? 1 : 0,
  }));
  const circle = { cx: size / 2, cy: size / 2, r, strokeWidth, fill: 'none' };

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={styles.fromTop}>
        <Circle {...circle} stroke={colors.border} />
        <AnimatedCircle
          {...circle}
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={[length, length]}
          animatedProps={animatedProps}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center, { padding: strokeWidth + 6 }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  fromTop: { transform: [{ rotate: '-90deg' }] },
  center: { alignItems: 'center', justifyContent: 'center' },
});
