import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { examOf, phaseOf, STANDING, standingOf, userOf } from '@shared/rules';
import type { Card, Case, Event, Exam } from '@shared/types';
import { clock, weekday, when } from '@/lib/format';
import { useData, useMe } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { ArrowCounterClockwiseIcon, CardsIcon, ChatCircleTextIcon, GavelIcon, ListChecksIcon, ScalesIcon, UsersIcon, type Icon } from './icons';
import { Badge, IconTile, Points, Row, T, type Tone } from './ui';

export function cardState(card: Card): { text: string; tone: Tone } {
  if (card.status === 'revoked') return { text: card.appeal?.state === 'accepted' ? 'Appeal accepted' : 'Revoked', tone: 'green' };
  if (card.status === 'settled') return { text: 'Settled', tone: 'plain' };
  if (card.appeal?.state === 'open') return { text: 'Appeal open', tone: 'yellow' };
  return { text: card.appeal ? 'Appeal rejected' : 'Active', tone: 'red' };
}
export function CardRow({ card, first }: { card: Card; first?: boolean }): ReactElement {
  const data = useData();
  const me = useMe();
  const exam = examOf(data, card.examId)?.code ?? 'Exam';
  const state = cardState(card);
  const who = me.role === 'student' ? exam : `${userOf(data, card.studentId)?.name ?? 'Student'}, ${exam}`;
  return <Row first={first} label={`${card.offence}, ${card.points} points, ${who}, ${state.text}`} onPress={() => router.push(`/card/${card.id}`)} left={<Points value={card.points} off={card.status !== 'active'} />} title={card.offence} text={`${who}\n${when(card.issuedAt)}`} right={state.text === 'Active' ? undefined : <Badge {...state} />} />;
}

export function DateTile({ at, live }: { at: number; live?: boolean }): ReactElement {
  const theme = useTheme();
  const color = live ? '#FFFFFF' : theme.redText;
  return (
    <View style={[styles.date, { backgroundColor: live ? theme.red : theme.redSoft }]}>
      <T kind="small" maxFontSizeMultiplier={1.1} style={{ color, fontSize: 12, lineHeight: 15 }}>{weekday(at)}</T>
      <T kind="heading" maxFontSizeMultiplier={1.1} style={{ color }}>{new Date(at).getDate()}</T>
    </View>
  );
}
export function ExamRow({ exam, now, first }: { exam: Exam; now: number; first?: boolean }): ReactElement {
  const live = phaseOf(exam, now) === 'live';
  return <Row first={first} label={`${exam.code}, ${exam.title}`} onPress={() => router.push(`/exam/${exam.id}`)} left={<DateTile at={exam.start} live={live} />} title={`${exam.code}, ${exam.title}`} text={`${clock(exam.start)} to ${clock(exam.end)}\n${exam.hall}`} right={live ? <Badge text="Now" tone="red" /> : undefined} />;
}

export const caseState = (item: Case): { text: string; tone: Tone } => ({ open: { text: 'Needs a date', tone: 'red' as const }, scheduled: { text: 'Hearing set', tone: 'yellow' as const }, closed: { text: 'Closed', tone: 'plain' as const }, dropped: { text: 'Dropped', tone: 'plain' as const } })[item.state];
export function CaseRow({ item, first }: { item: Case; first?: boolean }): ReactElement {
  const name = userOf(useData(), item.studentId)?.name ?? 'Student';
  return <Row first={first} onPress={() => router.push(`/case/${item.id}`)} left={<Points value={item.points} off={item.state === 'closed' || item.state === 'dropped'} />} title={name} text={item.hearingAt ? `Hearing: ${when(item.hearingAt)}` : `Opened ${when(item.openedAt)}`} right={<Badge {...caseState(item)} />} />;
}

const EVENT_ICONS: Record<Event['kind'], [Icon, Tone]> = { issued: [CardsIcon, 'red'], revoked: [ArrowCounterClockwiseIcon, 'green'], appeal: [ChatCircleTextIcon, 'yellow'], decision: [ScalesIcon, 'green'], case: [GavelIcon, 'red'], staff: [UsersIcon, 'plain'], offence: [ListChecksIcon, 'plain'] };
export function EventRow({ event, first, fresh }: { event: Event; first?: boolean; fresh?: boolean }): ReactElement {
  const theme = useTheme();
  const me = useMe();
  const [Glyph, tone] = EVENT_ICONS[event.kind];
  const open = event.cardId ? () => router.push(`/card/${event.cardId}`) : event.caseId && me.role !== 'invigilator' ? () => router.push(`/case/${event.caseId}`) : undefined;
  return <Row first={first} onPress={open} left={<IconTile icon={Glyph} tone={tone} />} title={event.title} text={`${event.body}\n${when(event.at)}`} right={fresh ? <View accessibilityLabel="New" style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: theme.red }} /> : undefined} />;
}

const TONES = { clear: 'green', noted: 'plain', yellow: 'yellow', red: 'red' } as const;
export function StandingBadge({ points }: { points: number }): ReactElement {
  const standing = standingOf(points);
  return <View style={{ alignSelf: 'center' }}><Badge text={STANDING[standing].label} tone={TONES[standing]} /></View>;
}

const styles = StyleSheet.create({ date: { width: 48, height: 52, borderRadius: 13, alignItems: 'center', justifyContent: 'center' } });
