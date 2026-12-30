import { useEffect, useId, useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { create } from 'zustand';

import { buzz } from '@/lib/haptics';
import { EASE_OUT, project, rubberband, SHEET } from '@/lib/motion';
import { EDGE, useTheme } from '@/lib/theme';
import { T } from './ui';

type Open = { id: string; title: string; content: ReactNode; onClose: () => void; closing: boolean };
const useSheets = create<{ list: Open[] }>(() => ({ list: [] }));

/** A panel from the bottom. Drawn by SheetHost, above the tabs. */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }): null {
  const id = useId();
  useEffect(() => {
    useSheets.setState(({ list }) => {
      if (open) return { list: [...list.filter((item) => item.id !== id), { id, title, content: children, onClose, closing: false }] };
      return list.some((item) => item.id === id) ? { list: list.map((item) => (item.id === id ? { ...item, closing: true } : item)) } : { list };
    });
  }, [open, id, title, children, onClose]);
  useEffect(() => () => useSheets.setState(({ list }) => ({ list: list.filter((item) => item.id !== id) })), [id]);
  return null;
}

export function SheetHost(): ReactElement {
  const list = useSheets((state) => state.list);
  return <>{list.map((item) => <Panel key={item.id} {...item} />)}</>;
}

function Panel({ id, title, content, onClose, closing }: Open): ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  const [height, setHeight] = useState(0);
  const y = useSharedValue(2000);
  const from = useSharedValue(0);
  const size = useSharedValue(1);

  useEffect(() => {
    if (!height) return;
    if (closing) {
      const gone = (): void => useSheets.setState(({ list }) => ({ list: list.filter((item) => item.id !== id) }));
      y.set(withTiming(height, { duration: 220, easing: EASE_OUT }, (done) => { if (done) scheduleOnRN(gone); }));
      return;
    }
    if (y.get() >= 2000) y.set(height);
    size.set(height);
    y.set(withSpring(0, SHEET));
  }, [height, closing, id, size, y]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => back.remove();
  }, [onClose]);

  const pan = useMemo(() => Gesture.Pan()
    .activeOffsetY([-10, 10])
    .onStart(() => { from.set(y.get()); })
    .onUpdate((event) => { const next = from.get() + event.translationY; y.set(next >= 0 ? next : rubberband(next, size.get())); })
    .onEnd((event) => {
      if (y.get() + project(event.velocityY) > size.get() * 0.45) scheduleOnRN(onClose);
      else { y.set(withSpring(0, { ...SHEET, velocity: event.velocityY })); scheduleOnRN(buzz, 'snap'); }
    }), [from, onClose, size, y]);

  const move = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const dim = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [0, size.get()], [1, 0], 'clamp') }));
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal pointerEvents={closing ? 'none' : 'auto'}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.shade }, dim]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} pointerEvents="box-none" style={styles.wrap}>
        <Animated.View onLayout={(event) => setHeight(event.nativeEvent.layout.height)} style={[styles.sheet, { backgroundColor: theme.bg, maxHeight: frame.height * 0.88 }, move]}>
          <GestureDetector gesture={pan}>
            <View style={styles.top}>
              <View style={[styles.grab, { backgroundColor: theme.line }]} />
              <T kind="heading" accessibilityRole="header">{title}</T>
            </View>
          </GestureDetector>
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false} showsVerticalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: EDGE, paddingBottom: insets.bottom + 20, gap: 14 }}>{content}</ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  top: { paddingHorizontal: EDGE, paddingTop: 10, paddingBottom: 14, gap: 16 },
  grab: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center' },
});
