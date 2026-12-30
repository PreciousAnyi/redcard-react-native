import { router } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import type { User } from '@shared/types';
import { Choices, MomentPicker } from '@/components/Choices';
import { CheckIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Badge, Button, Field, Heading, Panel, Row, T } from '@/components/ui';
import { plural } from '@/lib/format';
import { send, useData } from '@/lib/store';

type Job = 'chief' | 'officer' | 'invigilator';
const JOBS: { key: Job; label: string }[] = [{ key: 'invigilator', label: 'Invigilator' }, { key: 'chief', label: 'Chief' }, { key: 'officer', label: 'Exam officer' }];

export default function NewExam(): ReactElement {
  const { users } = useData();
  const [form, setForm] = useState({ code: '', title: '', hall: '' });
  const [day, setDay] = useState<number | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [hours, setHours] = useState(3);
  const [classes, setClasses] = useState<string[]>([]);
  const [team, setTeam] = useState<Record<string, Job>>({});
  const [busy, setBusy] = useState(false);
  const students = users.filter((user) => user.role === 'student');
  const departments = [...new Set(students.map((user) => user.department))].sort();
  const studentIds = students.filter((user) => classes.includes(user.department)).map((user) => user.id);
  const staff = users.filter((user) => user.role === 'invigilator' && user.status === 'active');
  const holding = (job: Job): string[] => Object.entries(team).filter(([, value]) => value === job).map(([id]) => id);
  const missing = !form.code.trim() || !form.title.trim() || !form.hall.trim() ? 'Fill in the course, title and hall' : day === null || hour === null ? 'Choose a day and time' : !studentIds.length ? 'Choose a class' : !holding('invigilator').length || !holding('chief').length || !holding('officer').length ? 'Choose an invigilator, a chief and an exam officer' : '';
  const give = (user: User, job: Job): void => setTeam((old) => {
    if (old[user.id] === job) { const { [user.id]: _gone, ...rest } = old; return rest; }
    // Only one chief and one exam officer.
    const rest = Object.fromEntries(Object.entries(old).filter(([, value]) => job === 'invigilator' || value !== job));
    return { ...rest, [user.id]: job };
  });
  const save = async (): Promise<void> => {
    const start = new Date(day ?? 0).setHours(hour ?? 0);
    setBusy(true);
    if (await send('POST', '/exams', { ...form, start, end: start + hours * 3_600_000, studentIds, invigilatorIds: holding('invigilator'), chiefId: holding('chief')[0], officerId: holding('officer')[0] }, 'Exam added, and the team has been told')) router.back();
    else setBusy(false);
  };
  const set = (key: keyof typeof form) => (value: string): void => setForm((old) => ({ ...old, [key]: value }));
  return (
    <Screen back title="Add an exam" footer={<>{!!missing && <T kind="small" color="soft" center>{missing}</T>}<Button title="Add exam" busy={busy} disabled={!!missing} onPress={() => void save()} /></>}>
      <View style={{ gap: 16 }}>
        <Field label="Course code" value={form.code} onChangeText={set('code')} autoCapitalize="characters" placeholder="IMT 313" maxLength={12} />
        <Field label="Title" value={form.title} onChangeText={set('title')} autoCapitalize="words" placeholder="Database Systems" maxLength={60} />
        <Field label="Hall" value={form.hall} onChangeText={set('hall')} autoCapitalize="words" placeholder="Lagoon Hall A" maxLength={40} />
        <MomentPicker day={day} hour={hour} onDay={setDay} onHour={setHour} />
        <T kind="label" color="soft">Length</T>
        <Choices items={[1, 2, 3].map((key) => ({ key, label: plural(key, 'hour') }))} value={hours} onChange={setHours} />
      </View>
      <Heading title={studentIds.length ? `Class, ${plural(studentIds.length, 'student')}` : 'Class'} />
      <Panel>{departments.map((name, index) => { const on = classes.includes(name); return <Row key={name} first={!index} title={name} text={plural(students.filter((user) => user.department === name).length, 'student')} onPress={() => setClasses(on ? classes.filter((item) => item !== name) : [...classes, name])} right={<Badge text={on ? 'Added' : 'Add'} tone={on ? 'green' : 'plain'} icon={on ? CheckIcon : undefined} />} />; })}{!departments.length && <Row first title="No students yet" text="They appear here once they create accounts" />}</Panel>
      <Heading title="Team" />
      <View style={{ gap: 18 }}>{staff.map((user) => <View key={user.id} style={{ gap: 8 }}><T kind="strong">{user.name}</T><Choices items={JOBS} value={team[user.id] ?? null} onChange={(job) => give(user, job)} /></View>)}</View>
    </Screen>
  );
}
