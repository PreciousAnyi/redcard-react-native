import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { CheckIcon, IdentificationCardIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Field, Segments, T } from '@/components/ui';
import { ApiError, call, type Session } from '@/lib/api';
import { buzz } from '@/lib/haptics';
import { first } from '@/lib/format';
import { EASE_OUT } from '@/lib/motion';
import { adopt } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { toast } from '@/lib/toast';

const POP = ZoomIn.duration(320).easing(EASE_OUT);

export default function Signup(): ReactElement {
  const theme = useTheme();
  const [role, setRole] = useState<'student' | 'invigilator'>('student');
  const [form, setForm] = useState({ name: '', no: '', department: '', password: '' });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Session | null>(null);
  const student = role === 'student';
  const errors = {
    name: form.name.trim().split(/\s+/).length < 2 && 'Enter your first and last name.',
    no: !/^[A-Z0-9/-]{4,20}$/i.test(form.no.trim()) && `Enter a valid ${student ? 'registration' : 'staff'} number.`,
    department: !form.department.trim() && 'Enter your department.',
    password: (form.password.length < 10 || !/\d/.test(form.password) || !/[a-z]/i.test(form.password)) && 'Use at least 10 characters, with a letter and a number.',
  };
  const set = (key: keyof typeof form) => (value: string): void => setForm((old) => ({ ...old, [key]: value }));
  const show = (key: keyof typeof form): string | undefined => (tried && errors[key]) || undefined;
  const go = async (): Promise<void> => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    setBusy(true);
    try {
      setMade(await call<Session>('POST', '/auth/register', { ...form, role }, false));
      buzz('success');
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Something went wrong. Please try again.', 'error');
    }
    setBusy(false);
  };
  if (made) {
    return (
      <Screen scroll={false} footer={<Button title="Continue" onPress={() => void adopt(made)} />}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
          <Animated.View entering={POP} style={{ width: 92, height: 126, borderRadius: 18, backgroundColor: theme.green, alignItems: 'center', justifyContent: 'center', marginBottom: 12, boxShadow: theme.shadow }}><CheckIcon size={48} color="#FFFFFF" weight="bold" /></Animated.View>
          <T kind="title" center>{`You're in, ${first(form.name.trim())}`}</T>
          <T color="soft" center style={{ maxWidth: 300 }}>{student ? 'Your record starts clear. You will see any card here the moment it is issued.' : 'The Exams Office will check your staff number. You can issue cards once they approve it.'}</T>
        </View>
      </Screen>
    );
  }
  return (
    <Screen back footer={<Button title="Create account" busy={busy} onPress={() => void go()} />}>
      <T kind="title" accessibilityRole="header" style={{ marginBottom: 20 }}>Create your account</T>
      <View style={{ gap: 18 }}>
        <Segments items={[{ key: 'student', label: 'Student' }, { key: 'invigilator', label: 'Invigilator' }]} value={role} onChange={setRole} />
        <Field label="Full name" value={form.name} onChangeText={set('name')} autoComplete="name" autoCapitalize="words" error={show('name')} />
        <Field label={student ? 'Registration number' : 'Staff number'} icon={IdentificationCardIcon} value={form.no} onChangeText={set('no')} autoCapitalize="characters" error={show('no')} />
        <Field label="Department" value={form.department} onChangeText={set('department')} autoCapitalize="words" error={show('department')} />
        <Field label="Password" secret value={form.password} onChangeText={set('password')} autoCapitalize="none" autoComplete="new-password" error={show('password')} />
        {!tried && <T kind="small" color="soft">At least 10 characters, with a letter and a number.</T>}
      </View>
    </Screen>
  );
}
