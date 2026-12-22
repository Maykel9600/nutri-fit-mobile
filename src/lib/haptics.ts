import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Vibraciones breves. Un fallo (dispositivo sin motor) nunca interrumpe la acción. */
const run = (promise: Promise<void>) => void promise.catch(() => undefined);

const android = (type: Haptics.AndroidHaptics) => run(Haptics.performAndroidHapticsAsync(type));

export const haptics = {
  /** Marcar o desmarcar algo. */
  tick: () =>
    Platform.OS === 'android' ? android(Haptics.AndroidHaptics.Context_Click) : run(Haptics.selectionAsync()),
  /** Algo completado: día de hábitos, entreno, récord. */
  success: () =>
    Platform.OS === 'android'
      ? android(Haptics.AndroidHaptics.Confirm)
      : run(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
