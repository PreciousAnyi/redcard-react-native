import { SchibstedGrotesk_400Regular } from '@expo-google-fonts/schibsted-grotesk/400Regular';
import { SchibstedGrotesk_500Medium } from '@expo-google-fonts/schibsted-grotesk/500Medium';
import { SchibstedGrotesk_600SemiBold } from '@expo-google-fonts/schibsted-grotesk/600SemiBold';
import { SchibstedGrotesk_700Bold } from '@expo-google-fonts/schibsted-grotesk/700Bold';
import { SchibstedGrotesk_800ExtraBold } from '@expo-google-fonts/schibsted-grotesk/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, type ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';

import { PhoneFrame } from '@/components/PhoneFrame';
import { SheetHost } from '@/components/Sheet';
import { ToastHost } from '@/components/ToastHost';
import { useLive, useStore } from '@/lib/store';
import { useDark, useTheme } from '@/lib/theme';

/** Pages that need sign-in. A page missing here would open for anyone. */
const INSIDE = ['exam/[id]', 'card/[id]', 'student/[id]', 'case/[id]', 'sheet/[id]', 'news/index', 'news/[id]', 'new-exam', 'capture', 'sheets', 'guide', 'notifications', 'offences'];

void SplashScreen.preventAutoHideAsync();

export default function RootLayout(): ReactElement | null {
  const [ready, failed] = useFonts({ SchibstedGrotesk_400Regular, SchibstedGrotesk_500Medium, SchibstedGrotesk_600SemiBold, SchibstedGrotesk_700Bold, SchibstedGrotesk_800ExtraBold });
  const loaded = useStore((state) => state.loaded);
  const signedIn = useStore((state) => !!state.userId);
  const theme = useTheme();
  const dark = useDark();
  const still = useReducedMotion();
  const show = (ready || !!failed) && loaded;
  useLive();
  useEffect(() => { if (show) void SplashScreen.hideAsync(); }, [show]);
  useEffect(() => { void SystemUI.setBackgroundColorAsync(theme.bg); }, [theme.bg]);
  if (!show) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <PhoneFrame>
        <Stack screenOptions={{ headerShown: false, animation: still ? 'fade' : 'default', contentStyle: { backgroundColor: theme.bg } }}>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="index" options={{ animation: 'fade' }} />
            <Stack.Screen name="login" />
            <Stack.Screen name="signup" />
            <Stack.Screen name="forgot" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
            <Stack.Screen name="issue" options={{ presentation: 'fullScreenModal', animation: still ? 'fade' : 'slide_from_bottom' }} />
            <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
            {INSIDE.map((name) => <Stack.Screen key={name} name={name} />)}
          </Stack.Protected>
        </Stack>
        <SheetHost />
        <ToastHost />
      </PhoneFrame>
    </GestureHandlerRootView>
  );
}
