import { Image } from 'expo-image';
import { useReducedMotion } from 'react-native-reanimated';

const SOURCES = {
  apple: require('../../../assets/models/apple.webp'),
  dumbbell: require('../../../assets/models/dumbbell.webp'),
  trophy: require('../../../assets/models/trophy.webp'),
} as const;

export type ModelName = keyof typeof SOURCES;

/**
 * Objeto 3D que da una vuelta y se queda quieto. Son animaciones ya renderizadas (`tools/models`):
 * la app no carga un motor 3D. Con «Reducir movimiento» se ve solo la pose final. Es decorativo.
 */
export function Model3D({ name, size }: { name: ModelName; size: number }) {
  const reduceMotion = useReducedMotion();
  return (
    <Image
      source={SOURCES[name]}
      style={{ width: size, height: size }}
      contentFit="contain"
      autoplay={!reduceMotion}
      cachePolicy="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
