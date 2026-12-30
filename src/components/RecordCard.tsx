import { useEffect, useMemo, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { RED_AT, STANDING, standingOf } from '@shared/rules';
import type { User } from '@shared/types';
import { buzz } from '@/lib/haptics';
import { EASE_OUT, project, SNAP_BACK } from '@/lib/motion';
import { useTheme } from '@/lib/theme';
import { FlipHorizontalIcon } from './icons';
import { QR } from './QR';
import { T } from './ui';

const W = 254;
const H = 356;
const PAPER = '#FFFDFD';
const INK = '#26090C';

/** A student's record as a card that fills with red as points add up. Turn it over for the ID code. */
export function RecordCard({ user, points }: { user: User; points: number }): ReactElement {
  const theme = useTheme();
  const still = useReducedMotion();
  const level = Math.min(points / RED_AT, 1);
  const fill = useSharedValue(still ? level : 0);
  const turn = useSharedValue(0);
  const from = useSharedValue(0);
  useEffect(() => { fill.set(withDelay(still ? 0 : 250, withTiming(level, { duration: still ? 0 : 900, easing: EASE_OUT }))); }, [fill, level, still]);

  const gesture = useMemo(() => {
    const land = (to: number, velocity = 0): void => { 'worklet'; turn.set(withSpring(to, { ...SNAP_BACK, velocity })); scheduleOnRN(buzz, 'snap'); };
    const drag = Gesture.Pan().activeOffsetX([-12, 12]).failOffsetY([-14, 14])
      .onStart(() => { from.set(turn.get()); })
      .onUpdate((event) => { turn.set(from.get() + event.translationX / W); })
      .onEnd((event) => {
        const aim = Math.round(turn.get() + project(event.velocityX) / W / 2);
        land(Math.max(Math.round(from.get()) - 1, Math.min(Math.round(from.get()) + 1, aim)), event.velocityX / W);
      });
    const tap = Gesture.Tap().onEnd(() => { land(Math.round(turn.get()) + 1); });
    return Gesture.Exclusive(drag, tap);
  }, [from, turn]);

  const front = useAnimatedStyle(() => ({ transform: [{ perspective: 1100 }, { rotateY: `${turn.get() * 180}deg` }] }));
  const back = useAnimatedStyle(() => ({ transform: [{ perspective: 1100 }, { rotateY: `${turn.get() * 180 + 180}deg` }] }));
  const window = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(fill.get(), [0, 1], [H, 0]) }] }));
  const inside = useAnimatedStyle(() => ({ transform: [{ translateY: interpolate(fill.get(), [0, 1], [-H, 0]) }] }));

  const face = (color: string, line: string): ReactElement => (
    <View style={styles.content}>
      <View style={{ gap: 2 }}>
        <T kind="heading" style={{ color }} numberOfLines={2}>{user.name}</T>
        <T kind="small" style={{ color }}>{user.no}</T>
      </View>
      <View style={styles.half}>
        <View style={[styles.rule, { backgroundColor: line }]} />
        <T kind="small" style={{ color }}>10, yellow card</T>
      </View>
      <View style={styles.bottom}>
        <T maxFontSizeMultiplier={1} style={[styles.number, { color }]}>{points}</T>
        <T kind="label" style={{ color, marginBottom: 12 }}>{`of ${RED_AT}\npoints`}</T>
      </View>
    </View>
  );
  return (
    <GestureDetector gesture={gesture}>
      <View accessible accessibilityRole="button" accessibilityLabel={`${user.name}, ${points} of ${RED_AT} points, ${STANDING[standingOf(points)].label}`} accessibilityHint="Turns the card over to show your ID code" accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => turn.set(withTiming(Math.round(turn.get()) + 1, { duration: 300 }))} style={styles.wrap}>
        <Animated.View style={[styles.card, { boxShadow: theme.lift }, front]}>
          {face(INK, '#E3CFD1')}
          <Animated.View style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: '#BE0F17' }, window]}>
            <Animated.View style={[{ width: W, height: H }, inside]}>{face('#FFFFFF', 'rgba(255,255,255,0.45)')}</Animated.View>
          </Animated.View>
        </Animated.View>
        <Animated.View style={[styles.card, styles.behind, { boxShadow: theme.lift }, back]}>
          <QR value={`redcard:${user.no}`} size={176} />
          <View style={{ alignItems: 'center', gap: 2 }}>
            <T kind="heading" center style={{ color: INK }}>{user.name}</T>
            <T kind="small" center style={{ color: '#6F5356' }}>{user.no}</T>
            <T kind="small" center style={{ color: '#6F5356' }}>{user.department}</T>
          </View>
        </Animated.View>
        <View style={styles.hint}><FlipHorizontalIcon size={18} color={theme.soft} /><T kind="small" color="soft">Tap to turn over for your ID code</T></View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 18, alignSelf: 'center' },
  card: { width: W, height: H, borderRadius: 26, backgroundColor: PAPER, backfaceVisibility: 'hidden', overflow: 'hidden' },
  clip: { overflow: 'hidden' },
  behind: { position: 'absolute', top: 0, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 20 },
  content: { width: W, height: H, padding: 22, justifyContent: 'space-between' },
  half: { position: 'absolute', left: 22, right: 22, top: H / 2, gap: 4 },
  rule: { height: 1.5 },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  number: { fontFamily: 'SchibstedGrotesk_800ExtraBold', fontSize: 84, lineHeight: 88, letterSpacing: -4 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 7 },
});
