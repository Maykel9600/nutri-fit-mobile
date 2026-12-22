import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { pop, timing } from '@/ui/motion';
import { useTheme } from '@/ui/theme';

/** Círculo que se rellena al completarse. Al montar aparece ya en su estado, sin animación. */
export function CheckMark({ done, size }: { done: boolean; size: number }) {
  const { colors } = useTheme();
  const scale = useSharedValue(done ? 1 : 0.6);
  const opacity = useSharedValue(done ? 1 : 0);

  useEffect(() => {
    scale.set(done ? withSpring(1, pop) : withTiming(0.6, timing.press));
    opacity.set(withTiming(done ? 1 : 0, timing.press));
  }, [done, opacity, scale]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ scale: scale.get() }] }));
  return (
    <View>
      <Ionicons name="ellipse-outline" size={size} color={done ? colors.primary : colors.muted} />
      <Animated.View style={[StyleSheet.absoluteFill, animated]}>
        <Ionicons name="checkmark-circle" size={size} color={colors.primary} />
      </Animated.View>
    </View>
  );
}
