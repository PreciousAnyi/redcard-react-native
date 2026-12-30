import { router } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EDGE, useTheme } from '@/lib/theme';
import { CaretLeftIcon } from './icons';
import { IconButton, T } from './ui';

export const goBack = (): void => (router.canGoBack() ? router.back() : router.replace('/'));

/** A page with an optional back button and a footer that stays in reach of the thumb. */
export function Screen({ title, back, right, footer, children, scroll = true, tab }: { title?: string; back?: boolean; right?: ReactNode; footer?: ReactNode; children: ReactNode; scroll?: boolean; tab?: boolean }): ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = tab ? 28 : footer ? 20 : insets.bottom + 28;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={[styles.fill, { backgroundColor: theme.bg }]}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        {back && <IconButton icon={CaretLeftIcon} label="Go back" onPress={goBack} />}
        <T kind={back ? 'heading' : 'title'} accessibilityRole="header" style={styles.fill} numberOfLines={1}>{title}</T>
        {right}
      </View>
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: EDGE, paddingTop: 8, paddingBottom: bottom }}>{children}</ScrollView>
      ) : <View style={[styles.fill, { paddingHorizontal: EDGE, paddingTop: 8 }]}>{children}</View>}
      {footer && <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: theme.bg, borderTopColor: theme.line }]}>{footer}</View>}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: EDGE, paddingBottom: 10, minHeight: 60 },
  footer: { paddingHorizontal: EDGE, paddingTop: 12, gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
