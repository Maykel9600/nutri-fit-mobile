import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';

import { useI18n } from '@/i18n/useI18n';
import { useTheme } from '@/ui/theme';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 5 * 60_000 } },
});

export default function RootLayout() {
  const { colors, scheme } = useTheme();
  const { t } = useI18n();

  // Fondo de la ventana nativa: sin destellos blancos al navegar o abrir el teclado en oscuro.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.bg);
  }, [colors.bg]);

  const header = {
    headerShown: true,
    headerStyle: { backgroundColor: colors.card },
    headerTintColor: colors.text,
  } as const;

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="food-search" options={{ ...header, title: t('nav.foodSearch') }} />
        <Stack.Screen name="add-food" options={{ ...header, title: t('nav.amount') }} />
        <Stack.Screen name="custom-food" options={{ ...header, title: t('nav.customFood') }} />
        <Stack.Screen name="recipe" options={{ ...header, title: t('nav.recipe') }} />
        <Stack.Screen name="log-recipe" options={{ ...header, title: t('nav.logRecipe') }} />
        <Stack.Screen name="diet" options={{ ...header, title: t('nav.diet') }} />
        <Stack.Screen name="diet-swap" options={{ ...header, title: t('nav.dietSwap') }} />
        <Stack.Screen name="diet-log" options={{ ...header, title: t('nav.dietLog') }} />
        <Stack.Screen name="scan" options={{ ...header, title: t('nav.scan') }} />
        <Stack.Screen name="supplements" options={{ ...header, title: t('nav.supplements') }} />
        <Stack.Screen name="workout/[id]" options={{ ...header, title: t('nav.workout') }} />
        <Stack.Screen name="weekly" options={{ ...header, title: t('nav.weekly') }} />
        <Stack.Screen name="progress" options={{ ...header, title: t('nav.progress') }} />
        <Stack.Screen name="body-log" options={{ ...header, title: t('nav.bodyLog') }} />
        <Stack.Screen name="routine" options={{ ...header, title: t('nav.routine') }} />
        <Stack.Screen name="exercise-history" options={{ ...header, title: t('nav.exerciseHistory') }} />
        <Stack.Screen name="fasting" options={{ ...header, title: t('nav.fasting') }} />
        <Stack.Screen name="shopping" options={{ ...header, title: t('nav.shopping') }} />
        <Stack.Screen name="quick-add" options={{ ...header, title: t('nav.quickAdd') }} />
        <Stack.Screen name="settings" options={{ ...header, title: t('nav.settings') }} />
        <Stack.Screen
          name="exercise-picker"
          options={{ ...header, title: t('nav.exercisePicker'), presentation: 'modal' }}
        />
      </Stack>
    </QueryClientProvider>
  );
}
