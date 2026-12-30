import { router } from 'expo-router';
import { useState, type ReactElement } from 'react';
import Animated from 'react-native-reanimated';

import { examsFor, phaseOf } from '@shared/rules';
import type { Exam } from '@shared/types';
import { CalendarBlankIcon, PlusIcon } from '@/components/icons';
import { ExamRow } from '@/components/records';
import { Screen } from '@/components/Screen';
import { Button, Empty, Heading, Panel, Segments } from '@/components/ui';
import { month } from '@/lib/format';
import { rise } from '@/lib/motion';
import { useData, useMe } from '@/lib/store';
import { useNow } from '@/lib/use-now';

type Show = 'all' | 'upcoming' | 'past';

export default function Exams(): ReactElement {
  const me = useMe();
  const now = useNow();
  const [show, setShow] = useState<Show>('upcoming');
  const all = examsFor(useData(), me).filter((exam) => show === 'all' || (phaseOf(exam, now) === 'past') === (show === 'past'));
  const list = show === 'past' ? [...all].reverse() : all;
  const months: { name: string; exams: Exam[] }[] = [];
  for (const exam of list) {
    const name = month(exam.start);
    if (months.at(-1)?.name !== name) months.push({ name, exams: [] });
    months.at(-1)?.exams.push(exam);
  }
  return (
    <Screen tab title="Exam schedule" right={me.role === 'admin' ? <Button small title="Add" icon={PlusIcon} onPress={() => router.push('/new-exam')} /> : undefined}>
      <Segments items={[{ key: 'upcoming', label: 'Upcoming' }, { key: 'past', label: 'Past' }, { key: 'all', label: 'All' }]} value={show} onChange={setShow} />
      {months.length === 0 && <Empty icon={CalendarBlankIcon} title="No exams here" text={me.status === 'pending' ? 'Your exams appear once your account is approved.' : 'Exams you are part of will show up here.'} />}
      {months.map((group, index) => (
        <Animated.View key={`${show}${group.name}`} entering={rise(index)}>
          <Heading title={group.name} />
          <Panel>{group.exams.map((exam, place) => <ExamRow key={exam.id} exam={exam} now={now} first={!place} />)}</Panel>
        </Animated.View>
      ))}
    </Screen>
  );
}
