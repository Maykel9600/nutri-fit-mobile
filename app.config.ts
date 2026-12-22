import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'NutriFit',
  slug: 'nutrifit',
  scheme: 'nutrifit',
  version: '1.2.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'com.nutrifit.app',
    buildNumber: '3',
    supportsTablet: false,
  },
  android: {
    package: 'com.nutrifit.app',
    versionCode: 3,
    adaptiveIcon: {
      backgroundColor: '#13683B',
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
    ['expo-localization', { supportedLocales: ['es', 'en'] }],
    'expo-sharing',
    'expo-document-picker',
    [
      'expo-splash-screen',
      {
        // Los fondos de los temas claro y oscuro (src/ui/theme/tokens.ts).
        image: './assets/splash-icon.png',
        imageWidth: 180,
        backgroundColor: '#F4F6F8',
        dark: { image: './assets/splash-icon-dark.png', backgroundColor: '#0F1115' },
      },
    ],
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
