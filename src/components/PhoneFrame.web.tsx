import { useEffect, type ReactElement, type ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaFrameContext, SafeAreaInsetsContext } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { clock } from '@/lib/format';
import { useDark, useTheme } from '@/lib/theme';
import { useNow } from '@/lib/use-now';

const WIDTH = 390;
const HEIGHT = 844;

/** Shows the app inside a phone on a computer, and full screen on a phone. */
export function PhoneFrame({ children }: { children: ReactNode }): ReactElement {
  const { width, height } = useWindowDimensions();
  const theme = useTheme();
  const dark = useDark();
  const onPhone = width < 500;
  const scale = onPhone ? 1 : Math.min(1, (height - 32) / (HEIGHT + 24));
  useEffect(() => { document.documentElement.style.colorScheme = dark ? 'dark' : 'light'; }, [dark]);
  const inner = (
    <SafeAreaFrameContext.Provider value={{ x: 0, y: 0, width: onPhone ? width : WIDTH, height: onPhone ? height : HEIGHT }}>
      <SafeAreaInsetsContext.Provider value={onPhone ? { top: 10, bottom: 10, left: 0, right: 0 } : { top: 52, bottom: 30, left: 0, right: 0 }}>{children}</SafeAreaInsetsContext.Provider>
    </SafeAreaFrameContext.Provider>
  );
  if (onPhone) return <View style={[styles.fill, { backgroundColor: theme.bg }]}>{inner}</View>;
  return (
    <View style={[styles.page, { backgroundColor: dark ? '#0C0405' : '#F3E3E4' }]}>
      <View style={[styles.phone, { transform: [{ scale }], marginVertical: ((scale - 1) * (HEIGHT + 24)) / 2 }]}>
        <View style={[styles.screen, { backgroundColor: theme.bg }]}>
          {inner}
          <StatusBar color={theme.ink} />
          <View pointerEvents="none" style={[styles.home, { backgroundColor: theme.ink }]} />
        </View>
      </View>
    </View>
  );
}

function StatusBar({ color }: { color: string }): ReactElement {
  const now = useNow();
  return (
    <View pointerEvents="none" style={styles.status}>
      <Text style={[styles.time, { color }]}>{clock(now).replace(/[ap]m/, '').replace(/^(\d+)$/, '$1:00')}</Text>
      <Svg width={78} height={14} viewBox="0 0 78 14">
        <Path d="M1 9h2.500v3.500H1zM5.500 7H8v5.500H5.500zM10 4.500h2.500v8H10zM14.500 2H17v10.500h-2.500z" fill={color} />
        <Path d="M27 4.600a12 12 0 0 1 16 0M29.700 7.500a8 8 0 0 1 10.600 0M32.400 10.300a4 4 0 0 1 5.200 0" stroke={color} strokeWidth={2} fill="none" />
        <Rect x={51.500} y={1.500} width={22} height={11} rx={3} stroke={color} fill="none" opacity={0.5} />
        <Rect x={53} y={3} width={19} height={8} rx={1.800} fill={color} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, height: '100dvh' as unknown as number, overflow: 'hidden' },
  page: { ...({ WebkitFontSmoothing: 'antialiased' } as object), flex: 1, minHeight: '100dvh' as unknown as number, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  phone: { padding: 12, borderRadius: 60, backgroundColor: '#120607', boxShadow: '0 30px 80px rgba(80,8,14,0.35), inset 0 0 0 2px #4a2a2d' },
  // The transform keeps anything with a fixed position inside the phone.
  screen: { width: WIDTH, height: HEIGHT, borderRadius: 48, overflow: 'hidden', transform: [{ translateX: 0 }] },
  status: { position: 'absolute', top: 0, left: 0, right: 0, height: 50, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingLeft: 46, paddingRight: 30, paddingTop: 6 },
  time: { fontSize: 16, fontFamily: 'SchibstedGrotesk_600SemiBold' },
  home: { position: 'absolute', bottom: 8, alignSelf: 'center', width: 136, height: 5, borderRadius: 3, opacity: 0.85 },
});
