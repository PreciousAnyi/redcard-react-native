import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { canRevoke, cardsFor, examOf, userOf } from '@shared/rules';
import type { Card } from '@shared/types';
import { ArrowCounterClockwiseIcon, CardsIcon, GavelIcon, MagnifyingGlassIcon } from '@/components/icons';
import { CardRow, CaseRow } from '@/components/records';
import { RevokeSheet } from '@/components/RevokeSheet';
import { Screen } from '@/components/Screen';
import { Empty, Field, Panel, Segments, T, Tap } from '@/components/ui';
import { useData, useMe } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useNow } from '@/lib/use-now';

type Show = 'all' | 'active' | 'closed' | 'appeals' | 'cases';

export default function Cards(): ReactElement {
  const theme = useTheme();
  const data = useData();
  const me = useMe();
  const now = useNow();
  const admin = me.role === 'admin';
  const asked = useLocalSearchParams<{ show?: Show }>().show;
  const [search, setSearch] = useState('');
  const [revoking, setRevoking] = useState<Card | null>(null);
  const items: { key: Show; label: string }[] = admin
    ? [{ key: 'all', label: 'All' }, { key: 'appeals', label: 'Appeals' }, { key: 'cases', label: 'Cases' }]
    : [{ key: 'all', label: 'All' }, { key: 'active', label: 'Active' }, { key: 'closed', label: 'Closed' }];
  const show = items.find((item) => item.key === asked)?.key ?? 'all';
  const words = search.trim().toLowerCase();
  const matches = (card: Card): boolean => !words || [card.ref, card.offence, userOf(data, card.studentId)?.name, userOf(data, card.studentId)?.no, examOf(data, card.examId)?.code].some((text) => text?.toLowerCase().includes(words));
  const cards = cardsFor(data, me).filter((card) => (show === 'all' || (show === 'active' && card.status === 'active') || (show === 'closed' && card.status !== 'active') || (show === 'appeals' && card.appeal?.state === 'open' && card.status === 'active')) && matches(card));
  const cases = data.cases.filter((item) => !words || userOf(data, item.studentId)?.name.toLowerCase().includes(words));
  const empty = show === 'appeals' ? ['No open appeals', 'New appeals from students appear here.'] : words ? ['Nothing found', 'Try a name, a number or a course code.'] : me.role === 'student' ? ['No cards', 'Your record is clear here. Keep it that way.'] : ['No cards here', 'Cards appear here as soon as they are issued.'];
  return (
    <Screen tab title={admin ? 'Cards and cases' : me.role === 'student' ? 'My cards' : 'History'}>
      <View style={{ gap: 14, marginBottom: 18 }}>
        <Segments items={items} value={show} onChange={(key) => router.setParams({ show: key })} />
        {me.role !== 'student' && <Field label="Search" icon={MagnifyingGlassIcon} value={search} onChangeText={setSearch} placeholder="Name, number or course" returnKeyType="search" />}
      </View>
      {show === 'cases' ? (
        cases.length ? <Panel>{cases.map((item, index) => <CaseRow key={item.id} item={item} first={!index} />)}</Panel> : <Empty icon={GavelIcon} title="No cases" text="A case opens by itself when a student reaches 20 points." />
      ) : cards.length ? (
        <>
          <Panel>
            {cards.map((card, index) => (canRevoke(card, me, now) ? (
              <Swipeable key={card.id} friction={1.6} rightThreshold={36} overshootRight={false} containerStyle={{ backgroundColor: theme.surface }} childrenContainerStyle={{ backgroundColor: theme.surface }}
                renderRightActions={(_, __, row) => (
                  <Tap accessibilityLabel={`Revoke ${card.ref}`} onPress={() => { row.close(); setRevoking(card); }} style={{ width: 92, flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: theme.red }}><ArrowCounterClockwiseIcon size={22} color="#FFFFFF" weight="bold" /><T kind="small" style={{ color: '#FFFFFF' }}>Revoke</T></Tap>
                )}><CardRow card={card} first={!index} /></Swipeable>
            ) : <CardRow key={card.id} card={card} first={!index} />))}
          </Panel>
          {cards.some((card) => canRevoke(card, me, now)) && <T kind="small" color="soft" center style={{ marginTop: 14 }}>Swipe a card left to revoke it.</T>}
        </>
      ) : <Empty icon={CardsIcon} title={empty[0]} text={empty[1]} />}
      <RevokeSheet card={revoking} onClose={() => setRevoking(null)} />
    </Screen>
  );
}
