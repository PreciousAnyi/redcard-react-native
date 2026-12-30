import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { pointsOf } from '@shared/rules';
import type { User } from '@shared/types';
import { MagnifyingGlassIcon, UsersIcon } from '@/components/icons';
import { StandingBadge } from '@/components/records';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Avatar, Badge, Button, Empty, Field, Heading, Panel, Row, Segments, T } from '@/components/ui';
import { send, useData } from '@/lib/store';

export default function People(): ReactElement {
  const data = useData();
  const asked = useLocalSearchParams<{ show?: 'students' | 'staff' }>().show;
  const show = asked === 'staff' ? 'staff' : 'students';
  const [search, setSearch] = useState('');
  const [code, setCode] = useState<{ name: string; code: string } | null>(null);
  const [busy, setBusy] = useState('');
  const words = search.trim().toLowerCase();
  const people = data.users.filter((user) => !words || user.name.toLowerCase().includes(words) || user.no.toLowerCase().includes(words));
  const students = people.filter((user) => user.role === 'student').map((user) => ({ user, points: pointsOf(data, user.id) })).sort((a, b) => b.points - a.points || a.user.name.localeCompare(b.user.name));
  const staff = people.filter((user) => user.role !== 'student' && user.status === 'active');
  const waiting = people.filter((user) => user.status === 'pending');
  const resets = people.filter((user) => user.reset === 'asked');
  const review = async (user: User, approve: boolean): Promise<void> => { setBusy(user.id); await send('POST', `/staff/${user.id}/review`, { approve }, approve ? `${user.name} can now issue cards` : 'Request declined'); setBusy(''); };
  const reset = async (user: User): Promise<void> => { setBusy(user.id); const state = await send('POST', `/users/${user.id}/reset-code`); setBusy(''); if (state?.code) setCode({ name: user.name, code: state.code }); };
  return (
    <Screen tab title="People">
      <View style={{ gap: 14 }}>
        <Segments items={[{ key: 'students', label: 'Students' }, { key: 'staff', label: waiting.length + resets.length ? `Staff and requests (${waiting.length + resets.length})` : 'Staff' }]} value={show} onChange={(key) => router.setParams({ show: key })} />
        <Field label="Search" icon={MagnifyingGlassIcon} value={search} onChangeText={setSearch} placeholder="Name or number" returnKeyType="search" />
      </View>
      {show === 'students' ? (
        students.length ? <Panel style={{ marginTop: 18 }}>{students.map(({ user, points }, index) => <Row key={user.id} first={!index} onPress={() => router.push(`/student/${user.id}`)} left={<Avatar name={user.name} />} title={user.name} text={`${user.no}\n${user.department}`} right={<View style={{ alignItems: 'flex-end', gap: 3 }}><T kind="strong">{points}</T><StandingBadge points={points} /></View>} />)}</Panel> : <Empty icon={UsersIcon} title="Nobody found" text="Try another name or number." />
      ) : (
        <>
          {waiting.length > 0 && <Heading title="Waiting for approval" />}
          {waiting.map((user) => (
            <Panel key={user.id} style={{ marginBottom: 10 }}>
              <Row first left={<Avatar name={user.name} />} title={user.name} text={`${user.no}\n${user.department}`} />
              <View style={{ flexDirection: 'row', gap: 10, padding: 14, paddingTop: 2 }}><Button small title="Decline" kind="quiet" disabled={!!busy} onPress={() => void review(user, false)} style={{ flex: 1 }} /><Button small title="Approve" kind="good" busy={busy === user.id} onPress={() => void review(user, true)} style={{ flex: 1 }} /></View>
            </Panel>
          ))}
          {resets.length > 0 && <Heading title="Forgotten passwords" />}
          {resets.map((user) => <Panel key={user.id} style={{ marginBottom: 10 }}><Row first left={<Avatar name={user.name} />} title={user.name} text={`${user.no}\nCheck their ID first`} right={<Button small title="Get code" busy={busy === user.id} onPress={() => void reset(user)} />} /></Panel>)}
          <Heading title="Staff" />
          <Panel>{staff.map((user, index) => <Row key={user.id} first={!index} left={<Avatar name={user.name} />} title={user.name} text={`${user.no}\n${user.department}`} right={<Badge text={user.role === 'admin' ? 'Administrator' : 'Invigilator'} />} />)}</Panel>
        </>
      )}
      <Sheet open={!!code} title="One-time code" onClose={() => setCode(null)}>
        <T color="soft">{`Give this code to ${code?.name ?? ''} in person. It works once, for 24 hours, and will not be shown again.`}</T>
        <T selectable center style={{ fontFamily: 'SchibstedGrotesk_800ExtraBold', fontSize: 40, lineHeight: 52, letterSpacing: 4 }}>{code?.code}</T>
        <Button title="Done" onPress={() => setCode(null)} />
      </Sheet>
    </Screen>
  );
}
