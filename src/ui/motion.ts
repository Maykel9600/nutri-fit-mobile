import { Easing, FadeInDown, FadeOut, FadeOutDown, LinearTransition } from 'react-native-reanimated';

/**
 * Única fuente de tiempos y curvas de la app. Criterio:
 * - Se anima para confirmar un toque, mostrar un cambio de estado o evitar un salto; los números no se animan.
 * - Curva de salida (rápida al principio) y menos de 300 ms, salvo progreso y celebraciones.
 * - Con «Reducir movimiento» activado en el sistema, Reanimated salta directamente al estado final.
 */
const easeOut = Easing.bezier(0.23, 1, 0.32, 1);

export const timing = {
  press: { duration: 120, easing: easeOut },
  state: { duration: 220, easing: easeOut },
  progress: { duration: 600, easing: easeOut },
} as const;

/** Muelle con un rebote mínimo: solo para marcas de «hecho» y récords. */
export const pop = { duration: 400, dampingRatio: 0.65 } as const;

const from = (translateY: number) => ({ opacity: 0, transform: [{ translateY }] as [{ translateY: number }] });

/** Fila nueva en una lista ya visible. */
export const rowEnter = FadeInDown.duration(220).easing(easeOut).withInitialValues(from(-8));
export const rowExit = FadeOut.duration(140);
/** Los elementos vecinos se recolocan en vez de saltar. */
export const reflow = LinearTransition.duration(220).easing(easeOut);

/** Aviso inferior: entra y sale por abajo. */
export const toastEnter = FadeInDown.duration(260).easing(easeOut).withInitialValues(from(24));
export const toastExit = FadeOutDown.duration(180);

/** Elementos de una celebración, uno detrás de otro. */
export const staggerEnter = (index: number) =>
  FadeInDown.duration(300).delay(200 + index * 60).easing(easeOut).withInitialValues(from(10));
