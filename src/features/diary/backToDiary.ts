import { router } from 'expo-router';

/** Vuelve al diario cerrando buscador, escáner y formularios. */
export function backToDiary() {
  if (router.canDismiss()) router.dismissAll();
  else router.back();
}
