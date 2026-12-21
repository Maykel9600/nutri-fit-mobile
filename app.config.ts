import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'NutriFit',
  slug: 'nutrifit',
  scheme: 'nutrifit',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  ios: {
    bundleIdentifier: 'com.nutrifit.app',
    supportsTablet: false,
  },
  android: {
    package: 'com.nutrifit.app',
    adaptiveIcon: {
      backgroundColor: '#0F1115',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    './plugins/with-short-cmake-paths',
    'expo-router',
    'expo-sqlite',
    [
      'expo-camera',
      {
        cameraPermission: 'NutriFit usa la cámara para escanear el código de barras de los alimentos.',
        recordAudioAndroid: false,
      },
    ],
  ],
  experiments: { typedRoutes: true },
};

export default config;
