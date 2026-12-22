import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { timing } from '@/ui/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props extends Omit<PressableProps, 'style' | 'onPressIn' | 'onPressOut'> {
  style?: StyleProp<ViewStyle>;
  /** Apariencia de desactivado. */
  dimmed?: boolean;
}

/** Pulsable que cede un poco bajo el dedo: confirma el toque al instante. */
export function Touchable({ style, dimmed = false, ...rest }: Props) {
  const pressed = useSharedValue(0);
  const animated = useAnimatedStyle(() => ({
    opacity: (dimmed ? 0.6 : 1) - pressed.get() * 0.15,
    transform: [{ scale: 1 - pressed.get() * 0.03 }],
  }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={() => pressed.set(withTiming(1, timing.press))}
      onPressOut={() => pressed.set(withTiming(0, timing.press))}
      style={[style, animated]}
    />
  );
}
