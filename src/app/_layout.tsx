import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { colors } from '@/ui/theme';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 5 * 60_000 } },
});

const header = {
  headerShown: true,
  headerStyle: { backgroundColor: colors.card },
  headerTintColor: colors.text,
} as const;

export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="food-search" options={{ ...header, title: 'Buscar alimento' }} />
        <Stack.Screen name="add-food" options={{ ...header, title: 'Cantidad' }} />
        <Stack.Screen name="scan" options={{ ...header, title: 'Escanear código' }} />
        <Stack.Screen name="supplements" options={{ ...header, title: 'Suplementación' }} />
        <Stack.Screen name="workout/[id]" options={{ ...header, title: 'Entreno' }} />
        <Stack.Screen name="weekly" options={{ ...header, title: 'Resumen semanal' }} />
        <Stack.Screen name="exercise-picker" options={{ ...header, title: 'Añadir ejercicio', presentation: 'modal' }} />
      </Stack>
    </QueryClientProvider>
  );
}
