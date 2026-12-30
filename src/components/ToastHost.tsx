import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EASE_OUT } from '@/lib/motion';
import { useTheme } from '@/lib/theme';
import { useToast } from '@/lib/toast';
import { CheckCircleIcon, WarningCircleIcon } from './icons';
import { T } from './ui';

const ENTER = FadeInUp.duration(260).easing(EASE_OUT);
const EXIT = FadeOutUp.duration(200).easing(EASE_OUT);

export function ToastHost(): ReactElement | null {
  const toast = useToast((state) => state.toast);
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  const Glyph = toast.tone === 'good' ? CheckCircleIcon : WarningCircleIcon;
  return (
    <Animated.View key={toast.id} entering={ENTER} exiting={EXIT} accessibilityLiveRegion="assertive" accessibilityRole="alert" pointerEvents="none" style={[styles.toast, { top: insets.top + 8, backgroundColor: theme.ink, boxShadow: theme.lift }]}>
      <Glyph size={22} color={toast.tone === 'good' ? (theme.bg === '#15080A' ? '#0F7544' : '#74DEA8') : theme.bg === '#15080A' ? '#AE0D15' : '#FF9095'} weight="fill" />
      <T kind="label" style={{ color: theme.bg, flex: 1 }}>{toast.text}</T>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ toast: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16 } });
