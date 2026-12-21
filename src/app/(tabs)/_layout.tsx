import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

import { colors } from '@/ui/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IconName) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} color={typeof color === 'string' ? color : undefined} size={size} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen name="today" options={{ title: 'Hoy', tabBarIcon: tabIcon('today-outline') }} />
      <Tabs.Screen name="diary" options={{ title: 'Diario', tabBarIcon: tabIcon('restaurant-outline') }} />
      <Tabs.Screen name="train" options={{ title: 'Entreno', tabBarIcon: tabIcon('barbell-outline') }} />
      <Tabs.Screen name="habits" options={{ title: 'Hábitos', tabBarIcon: tabIcon('checkbox-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: tabIcon('person-outline') }} />
    </Tabs>
  );
}
