import { router } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import type { Role } from '@shared/types';
import { BellIcon, BookOpenIcon, ImagesIcon, ListChecksIcon, NewspaperIcon, SignOutIcon, UserSwitchIcon } from '@/components/icons';
import { QR } from '@/components/QR';
import { Screen } from '@/components/Screen';
import { Avatar, Badge, Button, Heading, IconTile, Panel, Row, Segments, T } from '@/components/ui';
import { openDemo, setTheme, signOut, useMe, useStore } from '@/lib/store';
import { toast } from '@/lib/toast';

const NAMES: Record<Role, string> = { student: 'Student', invigilator: 'Invigilator', admin: 'Administrator' };

export default function Account(): ReactElement {
  const me = useMe();
  const theme = useStore((state) => state.theme);
  const demo = useStore((state) => state.demo);
  const [busy, setBusy] = useState(false);
  const become = async (role: Role): Promise<void> => {
    if (busy || (role === me.role && me.sample)) return;
    setBusy(true);
    if (await openDemo(role)) { toast(`You are now the ${NAMES[role].toLowerCase()}`); router.navigate('/home'); }
    setBusy(false);
  };
  return (
    <Screen tab title="Account">
      <Panel style={{ padding: 18, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <Avatar name={me.name} size={60} />
          <View style={{ flex: 1, gap: 2 }}><T kind="heading">{me.name}</T><T kind="small" color="soft">{me.no}</T><T kind="small" color="soft">{me.department}{me.level ? `, ${me.level}` : ''}</T></View>
          {me.role === 'student' && <View style={{ backgroundColor: '#FFFFFF', padding: 7, borderRadius: 12 }}><QR value={`redcard:${me.no}`} size={62} /></View>}
        </View>
        <Badge text={me.status === 'pending' ? 'Waiting for approval' : NAMES[me.role]} tone={me.status === 'pending' ? 'yellow' : 'red'} />
      </Panel>
      {demo && (
        <>
          <Heading title="See the demo as" />
          <Segments items={[{ key: 'student', label: 'Student' }, { key: 'invigilator', label: 'Invigilator' }, { key: 'admin', label: 'Admin' }]} value={me.role} onChange={(role) => void become(role)} />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}><UserSwitchIcon size={18} color="#9A7B7E" /><T kind="small" color="soft" style={{ flex: 1 }}>Issue a card as the invigilator, then switch to the student to see it arrive.</T></View>
        </>
      )}
      <Heading title="Appearance" />
      <Segments items={[{ key: 'system', label: 'Automatic' }, { key: 'light', label: 'Light' }, { key: 'dark', label: 'Dark' }]} value={theme} onChange={setTheme} />
      <Heading title="More" />
      <Panel>
        <Row first left={<IconTile icon={BellIcon} />} title="Notifications" onPress={() => router.push('/notifications')} />
        <Row left={<IconTile icon={NewspaperIcon} />} title="News" onPress={() => router.push('/news')} />
        <Row left={<IconTile icon={BookOpenIcon} />} title="How RedCard works" onPress={() => router.push('/guide')} />
        <Row left={<IconTile icon={ListChecksIcon} />} title="Offences and points" onPress={() => router.push('/offences')} />
        {me.role !== 'student' && me.status === 'active' && <Row left={<IconTile icon={ImagesIcon} />} title="Saved sheets" onPress={() => router.push('/sheets')} />}
      </Panel>
      <Button title="Sign out" icon={SignOutIcon} kind="danger" onPress={signOut} style={{ marginTop: 24 }} />
    </Screen>
  );
}
