import { Tabs } from 'expo-router';
import type { ReactElement } from 'react';

import { TabBar } from '@/components/TabBar';
import { useTheme } from '@/lib/theme';

export default function TabsLayout(): ReactElement {
  const theme = useTheme();
  return (
    <Tabs tabBar={({ state }) => <TabBar active={state.routes[state.index]?.name ?? 'home'} />} screenOptions={{ headerShown: false, animation: 'none', sceneStyle: { backgroundColor: theme.bg } }}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="exams" />
      <Tabs.Screen name="cards" />
      <Tabs.Screen name="people" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}
