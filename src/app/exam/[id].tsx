import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { acceptsCards, examOf, phaseOf, userOf } from '@shared/rules';
import { CameraIcon, CheckIcon, ClockIcon, ImagesIcon, MagnifyingGlassIcon, MapPinIcon, PlusIcon, ScanIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Avatar, Badge, Button, Empty, Field, Heading, IconTile, Panel, Row, T } from '@/components/ui';
import { clock, day, left, longDate, plural } from '@/lib/format';
import { buzz } from '@/lib/haptics';
import { CSS_EASE_OUT } from '@/lib/motion';
import { send, useData, useMe } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useNow } from '@/lib/use-now';

export default function ExamPage(): ReactElement {
  const theme = useTheme();
  const data = useData();
  const me = useMe();
  const now = useNow();
  const exam = examOf(data, useLocalSearchParams<{ id: string }>().id);
  const [search, setSearch] = useState('');
  const [pending, setPending] = useState<Record<string, boolean>>({});
  if (!exam) return <Screen back title="Exam"><Empty icon={ClockIcon} title="Exam not found" text="It may have been removed." /></Screen>;
  const phase = phaseOf(exam, now);
  const present = data.attendance[exam.id] ?? {};
  const staff = me.role !== 'student';
  const open = staff && acceptsCards(exam, now);
  const words = search.trim().toLowerCase();
  const students = exam.studentIds.map((id) => userOf(data, id)).filter((user) => !!user && (!words || user.name.toLowerCase().includes(words) || user.no.toLowerCase().includes(words)));
  const sheets = data.sheets.filter((sheet) => sheet.examId === exam.id).length;
  const isHere = (id: string): boolean => pending[id] ?? !!present[id];
  const mark = async (id: string): Promise<void> => {
    const next = !isHere(id);
    buzz('tick');
    // Shown at once, and put back if the server says no.
    setPending((old) => ({ ...old, [id]: next }));
    await send('PUT', `/exams/${exam.id}/attendance/${id}`, { present: next });
    setPending(({ [id]: _done, ...rest }) => rest);
  };
  const jobs = [{ id: exam.chiefId, job: 'Chief invigilator' }, { id: exam.officerId, job: 'Exam officer' }, ...exam.invigilatorIds.map((id) => ({ id, job: 'Invigilator' }))];
  return (
    <Screen back title={exam.code} footer={open && me.role === 'invigilator' ? (
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Scan ID" icon={ScanIcon} kind="quiet" onPress={() => router.push({ pathname: '/scan', params: { exam: exam.id } })} style={{ flex: 1 }} />
        <Button title="Issue a card" icon={PlusIcon} onPress={() => router.push({ pathname: '/issue', params: { exam: exam.id } })} style={{ flex: 1.2 }} />
      </View>
    ) : undefined}>
      <View style={{ gap: 8, marginBottom: 18 }}>
        <Badge text={phase === 'live' ? `Now, ${left(exam.end - now)} left` : phase === 'past' ? 'Finished' : day(exam.start, now)} tone={phase === 'live' ? 'red' : 'plain'} />
        <T kind="title" accessibilityRole="header">{exam.title}</T>
      </View>
      <Panel>
        <Row first left={<IconTile icon={ClockIcon} />} title={longDate(exam.start)} text={`${clock(exam.start)} to ${clock(exam.end)}`} />
        <Row left={<IconTile icon={MapPinIcon} />} title={exam.hall} text={me.role === 'student' ? (present[me.id] ? `You were checked in at ${clock(present[me.id])}` : phase === 'past' ? 'You were not checked in' : 'Bring your ID code') : plural(exam.studentIds.length, 'student')} />
      </Panel>
      {!staff && phase !== 'past' && (
        <>
          <Heading title="Before you go in" />
          <Panel>
            {['Arrive 30 minutes early', 'Leave phones and smart watches at the desk', 'Have your ID code ready on the Home tab'].map((text, index) => <Row key={text} first={!index} left={<CheckIcon size={20} color={theme.greenText} weight="bold" />} title={text} />)}
          </Panel>
        </>
      )}
      {staff && (
        <>
          <Heading title="Exam list" />
          {phase !== 'upcoming' && <T color="soft" style={{ marginTop: -8, marginBottom: 12 }}>{`${exam.studentIds.filter(isHere).length} of ${exam.studentIds.length} present${open ? '. Tap a student to check them in.' : ''}`}</T>}
          {exam.studentIds.length > 6 && <View style={{ marginBottom: 12 }}><Field label="Search" icon={MagnifyingGlassIcon} value={search} onChangeText={setSearch} placeholder="Name or number" /></View>}
          <Panel>
            {students.map((user, index) => {
              if (!user) return null;
              const here = isHere(user.id);
              const row = <Row first={!index} left={<Avatar name={user.name} />} title={user.name} text={user.no} right={phase === 'upcoming' ? <View /> : <Tick on={here} />} />;
              if (!open) return <View key={user.id}>{row}</View>;
              return <Pressable key={user.id} accessibilityRole="checkbox" accessibilityState={{ checked: here }} accessibilityLabel={`${user.name}, ${here ? 'present' : 'not checked in'}`} onPress={() => void mark(user.id)} style={({ pressed }) => pressed && { backgroundColor: theme.sunken }}>{row}</Pressable>;
            })}
            {!students.length && <Row first title="Nobody found" text="Try another name or number" />}
          </Panel>
          <Heading title="Attendance sheets" />
          <Panel>
            <Row first left={<IconTile icon={ImagesIcon} />} title={sheets ? plural(sheets, 'saved photo') : 'No photos yet'} text="Photos of the signed paper sheet" onPress={sheets ? () => router.push({ pathname: '/sheets', params: { exam: exam.id } }) : undefined} />
            {phase !== 'upcoming' && <Row left={<IconTile icon={CameraIcon} />} title="Add a photo" onPress={() => router.push({ pathname: '/capture', params: { exam: exam.id } })} />}
          </Panel>
          <Heading title="Team" />
          <Panel>{jobs.map(({ id, job }, index) => { const person = userOf(data, id); return <Row key={job + id} first={!index} left={<Avatar name={person?.name ?? '?'} />} title={person?.name ?? 'Staff'} text={job} />; })}</Panel>
        </>
      )}
    </Screen>
  );
}

function Tick({ on }: { on: boolean }): ReactElement {
  const theme = useTheme();
  return (
    <View style={{ width: 30, height: 30, borderRadius: 10, borderWidth: 2, borderColor: on ? theme.green : theme.line, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', top: -2, left: -2, width: 30, height: 30, borderRadius: 10, backgroundColor: theme.green, alignItems: 'center', justifyContent: 'center', opacity: on ? 1 : 0, transform: [{ scale: on ? 1 : 0.8 }], transitionProperty: ['opacity', 'transform'], transitionDuration: 160, transitionTimingFunction: CSS_EASE_OUT }}><CheckIcon size={17} color="#FFFFFF" weight="bold" /></Animated.View>
    </View>
  );
}
