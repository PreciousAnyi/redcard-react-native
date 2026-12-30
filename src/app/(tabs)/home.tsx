import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cardsFor, examsFor, overview, perDay, phaseOf, pointsOf, STANDING, standingOf, unseen } from '@shared/rules';
import type { Exam } from '@shared/types';
import { BellIcon, BookOpenIcon, CameraIcon, CardsIcon, ClockIcon, ImagesIcon, ListChecksIcon, NewspaperIcon, PlusIcon, ScanIcon, type Icon } from '@/components/icons';
import { RecordCard } from '@/components/RecordCard';
import { CardRow, ExamRow, StandingBadge } from '@/components/records';
import { Avatar, Button, Heading, IconButton, IconTile, Panel, Row, T, Tap } from '@/components/ui';
import { clock, day, left, plural, weekday } from '@/lib/format';
import { rise } from '@/lib/motion';
import { useData, useMe, useStore } from '@/lib/store';
import { EDGE, useTheme } from '@/lib/theme';
import { useNow } from '@/lib/use-now';

export default function Home(): ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const count = unseen(useData(), me.id);
  const offline = useStore((state) => state.offline);
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: EDGE, paddingTop: insets.top + 10, paddingBottom: 30 }}>
      <View style={styles.top}>
        <Avatar name={me.name} size={46} />
        <View style={{ flex: 1 }}>
          <T kind="small" color="soft">{me.role === 'admin' ? 'Exams Office' : me.no}</T>
          <T kind="heading" numberOfLines={1}>{me.name}</T>
        </View>
        <IconButton icon={BellIcon} label={count ? `Notifications, ${count} new` : 'Notifications'} dot={count > 0} onPress={() => router.push('/notifications')} />
      </View>
      {offline && <View style={[styles.offline, { backgroundColor: theme.yellowSoft }]}><T kind="small" color="yellowText">No connection. You are seeing the last saved records.</T></View>}
      {me.role === 'student' ? <StudentHome /> : me.role === 'admin' ? <AdminHome /> : <InvigilatorHome />}
    </ScrollView>
  );
}

function News(): ReactElement {
  const latest = useData().notices[0];
  return (
    <>
      <Heading title="News and guides" action="See all" onPress={() => router.push('/news')} />
      <Panel>
        {latest && <Row first left={<IconTile icon={NewspaperIcon} />} title={latest.title} text={day(latest.at)} onPress={() => router.push(`/news/${latest.id}`)} />}
        <Row first={!latest} left={<IconTile icon={BookOpenIcon} />} title="How RedCard works" text="Cards, points, appeals and hearings" onPress={() => router.push('/guide')} />
        <Row left={<IconTile icon={ListChecksIcon} />} title="Offences and points" text="What each offence costs" onPress={() => router.push('/offences')} />
      </Panel>
    </>
  );
}

function StudentHome(): ReactElement {
  const data = useData();
  const me = useMe();
  const now = useNow();
  const points = pointsOf(data, me.id);
  const next = examsFor(data, me).filter((exam) => phaseOf(exam, now) !== 'past')[0];
  const cards = cardsFor(data, me).slice(0, 2);
  return (
    <>
      <Animated.View entering={rise(0)} style={{ marginTop: 16 }}><RecordCard user={me} points={points} /></Animated.View>
      <View style={{ alignItems: 'center', gap: 8, marginTop: 22 }}>
        <StandingBadge points={points} />
        <T color="soft" center style={{ maxWidth: 300 }}>{STANDING[standingOf(points)].text}</T>
      </View>
      {next && <><Heading title="Next exam" action="All exams" onPress={() => router.navigate('/exams')} /><Panel><ExamRow first exam={next} now={now} /></Panel></>}
      {cards.length > 0 && <><Heading title="Latest cards" action="See all" onPress={() => router.navigate('/cards')} /><Panel>{cards.map((card, index) => <CardRow key={card.id} card={card} first={!index} />)}</Panel></>}
      <News />
    </>
  );
}

function InvigilatorHome(): ReactElement {
  const theme = useTheme();
  const data = useData();
  const me = useMe();
  const now = useNow();
  const exams = examsFor(data, me);
  const live = exams.find((exam) => phaseOf(exam, now) === 'live');
  const next = exams.filter((exam) => phaseOf(exam, now) === 'upcoming').slice(0, 2);
  const cards = cardsFor(data, me).slice(0, 3);
  if (me.status === 'pending') {
    return (
      <>
        <Panel style={{ padding: 22, gap: 10, marginTop: 8 }}>
          <IconTile icon={ClockIcon} tone="yellow" />
          <T kind="heading">Waiting for approval</T>
          <T color="soft">The Exams Office is checking your staff number. This page changes by itself once you are approved.</T>
        </Panel>
        <News />
      </>
    );
  }
  return (
    <>
      <Animated.View entering={rise(0)}>{live ? <Duty exam={live} now={now} /> : (
        <View style={[styles.hero, { backgroundColor: theme.red }]}>
          <T kind="small" style={{ color: theme.onRedSoft }}>No exam right now</T>
          <T kind="title" style={{ color: '#FFFFFF' }}>{next[0] ? `Next: ${next[0].code}, ${day(next[0].start)} at ${clock(next[0].start)}` : 'You have no exams coming up'}</T>
        </View>
      )}</Animated.View>
      <View style={styles.tools}>
        <Tool icon={ScanIcon} label="Check in" onPress={() => (live ? router.push({ pathname: '/scan', params: { exam: live.id } }) : router.navigate('/exams'))} />
        <Tool icon={CameraIcon} label="Sheet photo" onPress={() => router.push('/capture')} />
        <Tool icon={ImagesIcon} label="Saved sheets" onPress={() => router.push('/sheets')} />
      </View>
      {next.length > 0 && <><Heading title="Your next exams" action="All exams" onPress={() => router.navigate('/exams')} /><Panel>{next.map((exam, index) => <ExamRow key={exam.id} exam={exam} now={now} first={!index} />)}</Panel></>}
      <Heading title="Cards you issued" action={cards.length ? 'History' : undefined} onPress={() => router.navigate('/cards')} />
      <Panel>{cards.length ? cards.map((card, index) => <CardRow key={card.id} card={card} first={!index} />) : <Row first left={<IconTile icon={CardsIcon} tone="plain" />} title="No cards yet" text="Cards you issue are kept here" />}</Panel>
      <News />
    </>
  );
}

/** The old app's notice that you are billed to invigilate, now with a live clock and attendance. */
function Duty({ exam, now }: { exam: Exam; now: number }): ReactElement {
  const theme = useTheme();
  const present = Object.keys(useData().attendance[exam.id] ?? {}).length;
  const done = (now - exam.start) / (exam.end - exam.start);
  return (
    <View style={[styles.hero, { backgroundColor: theme.red, boxShadow: theme.lift }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <T kind="label" style={{ color: theme.onRedSoft }}>You are invigilating</T>
        <T kind="label" style={{ color: '#FFFFFF' }}>{`${left(exam.end - now)} left`}</T>
      </View>
      <View>
        <T kind="hero" style={{ color: '#FFFFFF' }}>{exam.code}</T>
        <T style={{ color: '#FFFFFF' }}>{`${exam.title}, ${exam.hall}`}</T>
      </View>
      <View style={{ gap: 7 }}>
        <View accessible accessibilityLabel={`${Math.round(done * 100)} percent of the exam has passed`} style={styles.track}><View style={[styles.done, { width: `${Math.max(2, Math.min(100, done * 100))}%` }]} /></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T kind="small" style={{ color: theme.onRedSoft }}>{clock(exam.start)}</T><T kind="small" style={{ color: theme.onRedSoft }}>{`${present} of ${exam.studentIds.length} present`}</T><T kind="small" style={{ color: theme.onRedSoft }}>{clock(exam.end)}</T></View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Issue a card" icon={PlusIcon} kind="onRed" onPress={() => router.push({ pathname: '/issue', params: { exam: exam.id } })} style={{ flex: 1.3 }} />
        <Tap onPress={() => router.push(`/exam/${exam.id}`)} outer={{ flex: 1 }} style={styles.ghost}><T kind="strong" style={{ color: '#FFFFFF' }}>Class list</T></Tap>
      </View>
    </View>
  );
}
function Tool({ icon, label, onPress }: { icon: Icon; label: string; onPress: () => void }): ReactElement {
  const theme = useTheme();
  return <Tap onPress={onPress} accessibilityLabel={label} outer={{ flex: 1 }} style={[styles.tool, { backgroundColor: theme.surface, borderColor: theme.line }]}><IconTile icon={icon} /><T kind="label" numberOfLines={1}>{label}</T></Tap>;
}

function AdminHome(): ReactElement {
  const theme = useTheme();
  const data = useData();
  const now = useNow();
  const totals = overview(data);
  const days = perDay(data, 14, now);
  const most = Math.max(1, ...days.map((item) => item.count));
  const waiting = totals.appeals + totals.cases + totals.waiting;
  const jobs = [
    { label: 'appeal to decide', many: 'appeals to decide', count: totals.appeals, go: () => router.navigate({ pathname: '/cards', params: { show: 'appeals' } }) },
    { label: 'open committee case', many: 'open committee cases', count: totals.cases, go: () => router.navigate({ pathname: '/cards', params: { show: 'cases' } }) },
    { label: 'person waiting for you', many: 'people waiting for you', count: totals.waiting, go: () => router.navigate({ pathname: '/people', params: { show: 'staff' } }) },
  ].filter((item) => item.count);
  const peak = totals.byOffence[0]?.count ?? 1;
  const standings = [['clear', theme.green], ['noted', theme.faint], ['yellow', theme.yellow], ['red', theme.red]] as const;
  const students = Object.values(totals.standings).reduce((sum, value) => sum + value, 0);
  return (
    <>
      <Animated.View entering={rise(0)} style={[styles.hero, { backgroundColor: theme.red, boxShadow: theme.lift, gap: 12 }]}>
        <T kind="title" style={{ color: '#FFFFFF' }}>{waiting ? `${plural(waiting, 'thing needs', 'things need')} your decision` : 'Nothing is waiting for you'}</T>
        {jobs.map((job) => (
          <Tap key={job.label} onPress={job.go} style={styles.job}>
            <T kind="heading" style={{ color: '#FFFFFF', minWidth: 22 }}>{job.count}</T>
            <T kind="strong" style={{ color: '#FFFFFF', flex: 1 }}>{job.count === 1 ? job.label : job.many}</T>
            <T kind="label" style={{ color: '#FFFFFF' }}>Open</T>
          </Tap>
        ))}
      </Animated.View>
      <Heading title="Cards in the last 14 days" />
      <Panel style={{ padding: 18, gap: 8 }}>
        <View accessible accessibilityLabel={`${plural(days.reduce((sum, item) => sum + item.count, 0), 'card')} in 14 days`} style={styles.chart}>
          {days.map((item) => (
            <View key={item.at} style={styles.column}>
              <T kind="small" color="soft" maxFontSizeMultiplier={1} style={{ fontSize: 12, lineHeight: 15 }}>{item.count || ''}</T>
              <View style={{ width: '100%', height: item.count ? 12 + (item.count / most) * 78 : 3, borderRadius: item.count ? 5 : 2, backgroundColor: item.count ? theme.red : theme.line }} />
              <T kind="small" color="soft" maxFontSizeMultiplier={1} style={{ fontSize: 11, lineHeight: 14 }}>{weekday(item.at)[0]}</T>
            </View>
          ))}
        </View>
      </Panel>
      <Heading title="Most common offences" action="Edit points" onPress={() => router.push('/offences')} />
      <Panel style={{ padding: 18, gap: 14 }}>
        {totals.byOffence.slice(0, 5).map((item) => (
          <View key={item.title} accessible accessibilityLabel={`${item.title}, ${plural(item.count, 'card')}`} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T kind="label">{item.title}</T><T kind="label">{item.count}</T></View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.sunken }}><View style={{ width: `${(item.count / peak) * 100}%`, height: 8, borderRadius: 4, backgroundColor: theme.red }} /></View>
          </View>
        ))}
      </Panel>
      <Heading title="Where students stand" action="All students" onPress={() => router.navigate({ pathname: '/people', params: { show: 'students' } })} />
      <Panel style={{ padding: 18, gap: 16 }}>
        <View style={{ flexDirection: 'row', height: 16, gap: 3 }}>{standings.map(([key, color]) => totals.standings[key] > 0 && <View key={key} style={{ flex: totals.standings[key] / students, backgroundColor: color, borderRadius: 5 }} />)}</View>
        <View style={styles.legend}>{standings.map(([key, color]) => <View key={key} style={styles.key}><View style={{ width: 11, height: 15, borderRadius: 3, backgroundColor: color }} /><T kind="label" style={{ flex: 1 }}>{STANDING[key].label}</T><T kind="label">{totals.standings[key]}</T></View>)}</View>
      </Panel>
      <News />
    </>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  offline: { borderRadius: 12, padding: 12, marginBottom: 14 },
  hero: { borderRadius: 26, padding: 20, gap: 18 },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.25)' },
  done: { height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  ghost: { minHeight: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)' },
  tools: { flexDirection: 'row', gap: 10, marginTop: 14 },
  tool: { borderWidth: 1, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 6, alignItems: 'center', gap: 8 },
  job: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 14, paddingHorizontal: 14, minHeight: 50 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 128 },
  column: { flex: 1, alignItems: 'center', gap: 4 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, columnGap: 24 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '45%' },
});
