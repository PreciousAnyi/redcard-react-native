import { router } from 'expo-router';
import { useRef, useState, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaFrame } from 'react-native-safe-area-context';

import { CalendarBlankIcon, CardsIcon, ChatCircleTextIcon, GavelIcon, IdentificationCardIcon, PencilSimpleLineIcon, type Icon } from '@/components/icons';
import { goBack, Screen } from '@/components/Screen';
import { Button, T } from '@/components/ui';
import { useMe } from '@/lib/store';
import { EDGE, useTheme } from '@/lib/theme';

type Page = { icon: Icon; title: string; text: string };
const STUDENT: Page[] = [
  { icon: IdentificationCardIcon, title: 'Show your ID code', text: 'Your card on the Home tab has your ID code on the back. The invigilator scans it to check you in.' },
  { icon: CardsIcon, title: 'Points add up', text: 'Each offence has a set number of points. At 10 you hold a yellow card. At 20 the exam committee steps in.' },
  { icon: ChatCircleTextIcon, title: 'Appeal within 7 days', text: 'Open the card and say what happened. If your appeal is accepted, the points are removed at once.' },
  { icon: GavelIcon, title: 'A hearing is a fresh start', text: 'You see the date here and can bring one person. After the decision your points go back to 0.' },
];
const STAFF: Page[] = [
  { icon: CalendarBlankIcon, title: 'Check students in', text: 'Open the exam and scan each ID code, or tap names on the exam list. Photograph the paper sheet as a backup.' },
  { icon: CardsIcon, title: 'Issue a card', text: 'Choose the student and the offence, then write what you saw. Add a photo if you have one.' },
  { icon: PencilSimpleLineIcon, title: 'Three people sign', text: 'You, the chief invigilator and the exam officer each sign on your phone. Then pull the card up to issue it.' },
  { icon: GavelIcon, title: 'Mistakes can be fixed', text: 'You can revoke your own card for 24 hours. After that an administrator can. The reason always stays on file.' },
];

export default function Guide(): ReactElement {
  const theme = useTheme();
  const width = Math.min(useSafeAreaFrame().width, 700);
  const pages = useMe().role === 'student' ? STUDENT : STAFF;
  const [page, setPage] = useState(0);
  const list = useRef<ScrollView>(null);
  const last = page === pages.length - 1;
  return (
    <Screen back title="How RedCard works" scroll={false} footer={<><Button title={last ? 'Done' : 'Next'} onPress={() => (last ? goBack() : list.current?.scrollTo({ x: width * (page + 1), animated: true }))} /><Button title="See offences and points" kind="quiet" onPress={() => router.push('/offences')} /></>}>
      <ScrollView ref={list} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32} onScroll={(event) => setPage(Math.max(0, Math.min(pages.length - 1, Math.round(event.nativeEvent.contentOffset.x / width))))} style={{ marginHorizontal: -EDGE, flex: 1 }} contentContainerStyle={{ minHeight: '100%', alignItems: 'center' }}>
        {pages.map(({ icon: Glyph, title, text }, index) => (
          <View key={title} style={[styles.page, { width }]}>
            <View style={[styles.card, { backgroundColor: theme.red, boxShadow: theme.lift, transform: [{ rotate: `${index % 2 ? 4 : -4}deg` }] }]}><Glyph size={84} color="#FFFFFF" weight="duotone" /></View>
            <View style={{ gap: 10 }}><T kind="title" center>{title}</T><T color="soft" center style={{ maxWidth: 310 }}>{text}</T></View>
          </View>
        ))}
      </ScrollView>
      <View accessible accessibilityLabel={`Page ${page + 1} of ${pages.length}`} style={styles.dots}>{pages.map((item, index) => <View key={item.title} style={{ width: 9, height: 13, borderRadius: 3, backgroundColor: index === page ? theme.red : theme.line }} />)}</View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  page: { paddingVertical: 24, alignItems: 'center', justifyContent: 'center', gap: 44, paddingHorizontal: 28 },
  card: { width: 168, height: 232, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 7, justifyContent: 'center', paddingVertical: 18 },
});
