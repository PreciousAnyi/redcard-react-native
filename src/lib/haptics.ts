import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function buzz(kind: 'tick' | 'snap' | 'land' | 'success' | 'error'): void {
  if (Platform.OS === 'web') return;
  const run = {
    tick: () => Haptics.selectionAsync(),
    snap: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
    land: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
    success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
    error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
  }[kind];
  void run().catch(() => undefined);
}
