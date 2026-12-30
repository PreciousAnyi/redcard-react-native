import { router } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';

import { IdentificationCardIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Field, T } from '@/components/ui';
import { ApiError, call } from '@/lib/api';
import { toast } from '@/lib/toast';

export default function Forgot(): ReactElement {
  const [no, setNo] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (path: string, body: object, then: () => void): Promise<void> => {
    setBusy(true);
    try {
      await call('POST', path, body, false);
      then();
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.', 'error');
    }
    setBusy(false);
  };
  const save = (): void => void run('/auth/reset', { no, code, password }, () => { toast('Password changed. Sign in with the new one.'); router.replace('/login'); });
  return (
    <Screen back footer={asked ? <Button title="Save new password" busy={busy} disabled={code.trim().length < 8 || password.length < 10} onPress={save} /> : <Button title="Ask for a code" busy={busy} disabled={!no.trim()} onPress={() => void run('/auth/forgot', { no }, () => setAsked(true))} />}>
      <View style={{ gap: 6, marginBottom: 26 }}>
        <T kind="title" accessibilityRole="header">{asked ? 'Enter your code' : 'Reset your password'}</T>
        <T color="soft">{asked ? 'Take your ID to the Exams Office. They will give you an 8-digit code that works for 24 hours.' : 'The Exams Office checks who you are and gives you a code in person.'}</T>
      </View>
      <View style={{ gap: 18 }}>
        <Field label="Number" icon={IdentificationCardIcon} value={no} onChangeText={setNo} autoCapitalize="characters" editable={!asked} />
        {asked && <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={8} />}
        {asked && <Field label="New password" secret value={password} onChangeText={setPassword} autoCapitalize="none" autoComplete="new-password" />}
        {!asked && <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setAsked(true)} style={{ alignSelf: 'flex-start' }}><T kind="label" color="redText">I already have a code</T></Pressable>}
      </View>
    </Screen>
  );
}
