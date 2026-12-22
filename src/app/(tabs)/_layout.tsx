import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

import { useI18n } from '@/i18n/useI18n';
import { useTheme } from '@/ui/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Relleno en la pestaña activa: se distingue también sin el color. */
function tabIcon(name: IconName, active: IconName) {
  function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Ionicons name={focused ? active : name} color={typeof color === 'string' ? color : undefined} size={size} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen name="today" options={{ title: t('nav.today'), tabBarIcon: tabIcon('today-outline', 'today') }} />
      <Tabs.Screen name="diary" options={{ title: t('nav.diary'), tabBarIcon: tabIcon('restaurant-outline', 'restaurant') }} />
      <Tabs.Screen name="train" options={{ title: t('nav.workout'), tabBarIcon: tabIcon('barbell-outline', 'barbell') }} />
      <Tabs.Screen name="habits" options={{ title: t('nav.habits'), tabBarIcon: tabIcon('checkbox-outline', 'checkbox') }} />
      <Tabs.Screen name="profile" options={{ title: t('nav.profile'), tabBarIcon: tabIcon('person-outline', 'person') }} />
    </Tabs>
  );
}
