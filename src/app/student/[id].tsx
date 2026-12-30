import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { View } from 'react-native';

import { pointsOf, userOf } from '@shared/rules';
import { CardsIcon, UsersIcon } from '@/components/icons';
import { RecordCard } from '@/components/RecordCard';
import { CardRow, CaseRow, StandingBadge } from '@/components/records';
import { Screen } from '@/components/Screen';
import { Empty, Heading, Panel, T } from '@/components/ui';
import { plural } from '@/lib/format';
import { useData } from '@/lib/store';
import { useNow } from '@/lib/use-now';

export default function StudentPage(): ReactElement {
  const data = useData();
  const now = useNow();
  const user = userOf(data, useLocalSearchParams<{ id: string }>().id);
  if (!user) return <Screen back title="Student"><Empty icon={UsersIcon} title="Student not found" text="The account may have been removed." /></Screen>;
  const points = pointsOf(data, user.id);
  const cards = data.cards.filter((card) => card.studentId === user.id);
  const cases = data.cases.filter((item) => item.studentId === user.id);
  const exams = data.exams.filter((exam) => exam.studentIds.includes(user.id) && exam.end < now);
  const attended = exams.filter((exam) => data.attendance[exam.id]?.[user.id]).length;
  return (
    <Screen back title={user.name}>
      <View style={{ marginTop: 8 }}><RecordCard user={user} points={points} /></View>
      <View style={{ alignItems: 'center', gap: 8, marginTop: 20 }}><StandingBadge points={points} /><T color="soft" center>{`${user.department}${user.level ? `, ${user.level}` : ''}\nAttended ${attended} of ${plural(exams.length, 'past exam')}`}</T></View>
      {cases.length > 0 && <><Heading title="Committee cases" /><Panel>{cases.map((item, index) => <CaseRow key={item.id} item={item} first={!index} />)}</Panel></>}
      <Heading title="Cards" />
      {cards.length ? <Panel>{cards.map((card, index) => <CardRow key={card.id} card={card} first={!index} />)}</Panel> : <Empty icon={CardsIcon} title="A clear record" text="This student has never had a card." />}
    </Screen>
  );
}
