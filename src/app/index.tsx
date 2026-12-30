import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Role } from '@shared/types';
import { ChalkboardTeacherIcon, ScalesIcon, StudentIcon } from '@/components/icons';
import { Sheet } from '@/components/Sheet';
import { Button, IconTile, Panel, Row, T } from '@/components/ui';
import { call } from '@/lib/api';
import { SETTLE, SNAP_BACK } from '@/lib/motion';
import { openDemo } from '@/lib/store';
import { EDGE, useTheme } from '@/lib/theme';

const ROLES: { role: Role; title: string; text: string; icon: typeof StudentIcon }[] = [
  { role: 'invigilator', title: 'Invigilator', text: 'Issue cards and take attendance', icon: ChalkboardTeacherIcon },
  { role: 'student', title: 'Student', text: 'See your points and appeal a card', icon: StudentIcon },
  { role: 'admin', title: 'Administrator', text: 'Decide appeals, cases and staff', icon: ScalesIcon },
];

export default function Welcome(): ReactElement {
  const insets = useSafeAreaInsets();
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState<Role | null>(null);
  // A server run for a real school has no demo, so the button goes away there.
  const [demo, setDemo] = useState(true);
  useEffect(() => { call<{ demo: boolean }>('GET', '/health', undefined, false).then((server) => setDemo(server.demo), () => undefined); }, []);
  const start = async (role: Role): Promise<void> => {
    if (busy) return;
    setBusy(role);
    if (await openDemo(role)) setChoosing(false);
    setBusy(null);
  };
  return (
    <View style={[styles.page, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 16 }]}>
      <T kind="heading" color="redText" accessibilityRole="header">RedCard</T>
      <Fan />
      <View style={{ gap: 10 }}>
        <T kind="hero">Fair exams,{'\n'}on the record.</T>
        <T color="soft">Every offence is signed, every point is counted, and every student can answer back.</T>
      </View>
      <View style={{ gap: 10, marginTop: 26 }}>
        {demo && <Button title="Try the demo" onPress={() => setChoosing(true)} />}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Sign in" kind={demo ? 'quiet' : 'primary'} onPress={() => router.push('/login')} style={{ flex: 1 }} />
          <Button title="Create account" kind="quiet" onPress={() => router.push('/signup')} style={{ flex: 1 }} />
        </View>
      </View>
      <Sheet open={choosing} title="Try it as" onClose={() => setChoosing(false)}>
        <Panel>{ROLES.map((item, index) => <Row key={item.role} first={!index} left={<IconTile icon={item.icon} />} title={item.title} text={busy === item.role ? 'Opening...' : item.text} onPress={() => void start(item.role)} />)}</Panel>
        <T kind="small" color="soft" center>You get your own school with made-up people. Switch roles any time in Account.</T>
      </Sheet>
    </View>
  );
}

/** Three referee cards that fan out, and spread further when dragged. */
function Fan(): ReactElement {
  const theme = useTheme();
  const still = useReducedMotion();
  const open = useSharedValue(still ? 1 : 0);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  useEffect(() => { open.set(withDelay(150, withSpring(1, { ...SETTLE, duration: 700 }))); }, [open]);
  const pan = useMemo(() => Gesture.Pan()
    .onUpdate((event) => { x.set(event.translationX * 0.6); y.set(event.translationY * 0.6); })
    .onFinalize((event) => { x.set(withSpring(0, { ...SNAP_BACK, velocity: event.velocityX * 0.6 })); y.set(withSpring(0, { ...SNAP_BACK, velocity: event.velocityY * 0.6 })); }), [x, y]);
  const paper = useAnimatedStyle(() => ({ transform: [{ translateX: -76 * open.get() - x.get() * 0.5 }, { translateY: 12 * open.get() + y.get() * 0.2 }, { rotate: `${-15 * open.get() - x.get() * 0.05}deg` }] }));
  const yellow = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() * 0.2 }, { translateY: -8 * open.get() + y.get() * 0.5 }, { rotate: `${-2 * open.get()}deg` }] }));
  const red = useAnimatedStyle(() => ({ transform: [{ translateX: 76 * open.get() + x.get() }, { translateY: 14 * open.get() + y.get() }, { rotate: `${interpolate(open.get(), [0, 1], [0, 12]) + x.get() * 0.06}deg` }] }));
  return (
    <GestureDetector gesture={pan}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.fan}>
        <Animated.View style={[styles.card, { backgroundColor: '#FFFFFF', boxShadow: theme.lift }, paper]}><T style={[styles.big, { color: '#26090C' }]}>0</T></Animated.View>
        <Animated.View style={[styles.card, { backgroundColor: '#F2B705', boxShadow: theme.lift }, yellow]}><T style={[styles.big, { color: '#3D2900' }]}>10</T></Animated.View>
        <Animated.View style={[styles.card, { backgroundColor: '#BE0F17', boxShadow: theme.lift }, red]}><T style={[styles.big, { color: '#FFFFFF' }]}>20</T></Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: EDGE + 4 },
  fan: { flex: 1, minHeight: 240, alignItems: 'center', justifyContent: 'center' },
  card: { position: 'absolute', width: 142, height: 200, borderRadius: 20, padding: 16, justifyContent: 'flex-end' },
  big: { fontFamily: 'SchibstedGrotesk_800ExtraBold', fontSize: 58, lineHeight: 60, letterSpacing: -2.5 },
});
