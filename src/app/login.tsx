import { router } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';

import { IdentificationCardIcon, WarningCircleIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Field, T } from '@/components/ui';
import { ApiError, call, type Session } from '@/lib/api';
import { adopt } from '@/lib/store';
import { useTheme } from '@/lib/theme';

export default function Login(): ReactElement {
  const theme = useTheme();
  const [no, setNo] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const go = async (): Promise<void> => {
    setBusy(true);
    setProblem('');
    try {
      await adopt(await call<Session>('POST', '/auth/login', { no, password }, false));
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };
  return (
    <Screen back footer={<Button title="Sign in" busy={busy} disabled={!no.trim() || !password} onPress={() => void go()} />}>
      <View style={{ gap: 6, marginBottom: 26 }}>
        <T kind="title" accessibilityRole="header">Welcome back</T>
        <T color="soft">Use your registration number or staff number.</T>
      </View>
      <View style={{ gap: 18 }}>
        <Field label="Number" icon={IdentificationCardIcon} value={no} onChangeText={setNo} autoCapitalize="characters" autoComplete="username" placeholder="20231129274 or SP2041" returnKeyType="next" />
        <Field label="Password" secret value={password} onChangeText={setPassword} autoCapitalize="none" autoComplete="current-password" onSubmitEditing={() => { if (no.trim() && password) void go(); }} returnKeyType="go" />
        {!!problem && <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8 }}><WarningCircleIcon size={20} color={theme.redText} weight="fill" /><T kind="label" color="redText" style={{ flex: 1 }}>{problem}</T></View>}
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => router.push('/forgot')} style={{ alignSelf: 'flex-start' }}><T kind="label" color="redText">Forgotten password?</T></Pressable>
      </View>
    </Screen>
  );
}
