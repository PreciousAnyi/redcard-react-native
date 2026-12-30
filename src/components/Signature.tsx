import { useMemo, useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedProps, useSharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

import { useTheme } from '@/lib/theme';
import { ArrowCounterClockwiseIcon, CheckIcon } from './icons';
import { Button, T } from './ui';

const AnimatedPath = Animated.createAnimatedComponent(Path);
export const PAD = { width: 300, height: 130 };

export function SignatureView({ path, height = 56 }: { path: string; height?: number }): ReactElement {
  const theme = useTheme();
  return <Svg height={height} width={(height * PAD.width) / PAD.height} viewBox={`0 0 ${PAD.width} ${PAD.height}`}><Path d={path} stroke={theme.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>;
}

/** Draw with a finger. Lines are kept as SVG, so they stay sharp and small. */
export function SignaturePad({ onDone, name }: { onDone: (path: string) => void; name: string }): ReactElement {
  const theme = useTheme();
  const [strokes, setStrokes] = useState<string[]>([]);
  const scale = useSharedValue(1);
  const line = useSharedValue('');
  const pan = useMemo(() => {
    // A quick second stroke may have started by now, and must not lose its first points.
    const clear = (stroke: string): void => { 'worklet'; if (line.get() === stroke) line.set(''); };
    const keep = (stroke: string): void => { setStrokes((list) => [...list, stroke]); requestAnimationFrame(() => scheduleOnUI(clear, stroke)); };
    const at = (x: number, y: number): string => { 'worklet'; const point = (value: number, max: number): number => Math.round(Math.max(0, Math.min(max, value * scale.get())) * 10) / 10; return `${point(x, 300)} ${point(y, 130)}`; };
    return Gesture.Pan().minDistance(0)
      .onBegin((event) => { line.set(`M${at(event.x, event.y)}`); })
      .onUpdate((event) => { line.set(`${line.get()} L${at(event.x, event.y)}`); })
      .onFinalize(() => { if (line.get().includes('L')) scheduleOnRN(keep, line.get()); else line.set(''); });
  }, [line, scale]);
  const live = useAnimatedProps(() => ({ d: line.get() || 'M0 0' }));
  const path = strokes.join(' ');
  const enough = path.length > 60;
  return (
    <View style={{ gap: 14 }}>
      <T color="soft">{`${name}, sign in the box with your finger.`}</T>
      <GestureDetector gesture={pan}>
        <View accessibilityLabel="Signature box" onLayout={(event) => scale.set(PAD.width / event.nativeEvent.layout.width)} style={[styles.pad, { backgroundColor: theme.surface, borderColor: theme.line }]}>
          <View style={[styles.base, { backgroundColor: theme.line }]} />
          <Svg pointerEvents="none" width="100%" height="100%" viewBox={`0 0 ${PAD.width} ${PAD.height}`}>
            <Path d={path || 'M0 0'} stroke={theme.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <AnimatedPath animatedProps={live} stroke={theme.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
        </View>
      </GestureDetector>
      <View style={styles.row}>
        <Button title="Clear" icon={ArrowCounterClockwiseIcon} kind="quiet" disabled={!strokes.length} onPress={() => setStrokes([])} style={{ flex: 1 }} />
        <Button title="Sign" icon={CheckIcon} kind="good" disabled={!enough} onPress={() => onDone(path)} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { width: '100%', aspectRatio: PAD.width / PAD.height, borderRadius: 16, borderWidth: 1.5, overflow: 'hidden', ...({ touchAction: 'none', cursor: 'crosshair' } as object) },
  base: { position: 'absolute', left: 20, right: 20, bottom: 26, height: 1 },
  row: { flexDirection: 'row', gap: 10 },
});
