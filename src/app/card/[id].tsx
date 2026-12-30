import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { APPEAL_WINDOW, canAppeal, canRevoke, examOf, SIGNERS, userOf } from '@shared/rules';
import { ArrowCounterClockwiseIcon, CardsIcon, ChatCircleTextIcon, FilePdfIcon } from '@/components/icons';
import { cardState } from '@/components/records';
import { RevokeSheet } from '@/components/RevokeSheet';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { SignatureView } from '@/components/Signature';
import { Badge, Button, Empty, Field, Heading, IconButton, Panel, Points, Row, T } from '@/components/ui';
import { fileUrl } from '@/lib/api';
import { plural, when } from '@/lib/format';
import { rise } from '@/lib/motion';
import { shareReport } from '@/lib/report';
import { send, useData, useMe } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useNow } from '@/lib/use-now';

const JOBS = { invigilator: 'Invigilator', chief: 'Chief invigilator', officer: 'Exam officer' };

export default function CardPage(): ReactElement {
  const theme = useTheme();
  const data = useData();
  const me = useMe();
  const now = useNow();
  const { id } = useLocalSearchParams<{ id: string }>();
  const card = data.cards.find((item) => item.id === id);
  const [open, setOpen] = useState<'revoke' | 'appeal' | 'accept' | 'reject' | null>(null);
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  if (!card) return <Screen back title="Card"><Empty icon={CardsIcon} title="Card not found" text="It may belong to another account." /></Screen>;
  const exam = examOf(data, card.examId);
  const student = userOf(data, card.studentId);
  const name = (who?: string): string => userOf(data, who ?? '')?.name ?? 'Exams Office';
  const state = cardState(card);
  const { appeal } = card;
  const deciding = me.role === 'admin' && appeal?.state === 'open' && card.status === 'active';
  const daysLeft = Math.ceil((card.issuedAt + APPEAL_WINDOW - now) / 86_400_000);
  const steps = [
    { at: card.issuedAt, title: `Issued by ${name(card.issuedBy)}`, text: '', red: true },
    ...(appeal ? [{ at: appeal.at, title: `Appeal from ${student?.name ?? 'the student'}`, text: appeal.reason, red: false }] : []),
    ...(appeal?.decidedAt ? [{ at: appeal.decidedAt, title: `Appeal ${appeal.state} by ${name(appeal.decidedBy)}`, text: appeal.note ?? '', red: appeal.state === 'rejected' }] : []),
    ...(card.revoked && appeal?.state !== 'accepted' ? [{ at: card.revoked.at, title: `Revoked by ${name(card.revoked.by)}`, text: card.revoked.reason, red: false }] : []),
  ];
  const submit = async (): Promise<void> => {
    setBusy(true);
    const done = open === 'appeal' ? await send('POST', `/cards/${card.id}/appeal`, { reason: words }, 'Appeal sent to the Exams Office') : await send('POST', `/cards/${card.id}/decision`, { accept: open === 'accept', note: words }, open === 'accept' ? `Appeal accepted, ${plural(card.points, 'point')} removed` : 'Appeal rejected');
    setBusy(false);
    if (done) { setOpen(null); setWords(''); }
  };
  const footer = deciding ? (
    <View style={{ flexDirection: 'row', gap: 10 }}><Button title="Reject" kind="danger" onPress={() => setOpen('reject')} style={{ flex: 1 }} /><Button title="Accept appeal" kind="good" onPress={() => setOpen('accept')} style={{ flex: 1.4 }} /></View>
  ) : canAppeal(card, me, now) ? <Button title={`Appeal (${plural(daysLeft, 'day')} left)`} icon={ChatCircleTextIcon} onPress={() => setOpen('appeal')} />
    : canRevoke(card, me, now) ? <Button title="Revoke card" icon={ArrowCounterClockwiseIcon} kind="danger" onPress={() => setOpen('revoke')} /> : undefined;
  return (
    <Screen back title={card.ref} footer={footer} right={<IconButton icon={FilePdfIcon} label="Share PDF report" onPress={() => void shareReport(data, card)} />}>
      <Animated.View entering={rise(0)} style={{ flexDirection: 'row', gap: 18, alignItems: 'center', marginBottom: 20 }}>
        <Points value={card.points} off={card.status !== 'active'} size={84} />
        <View style={{ flex: 1, gap: 8 }}><T kind="title" accessibilityRole="header">{card.offence}</T><Badge {...state} /></View>
      </Animated.View>
      <Panel>
        <Row first title={student?.name ?? 'Student'} text={student?.no} />
        <Row title={exam ? `${exam.code}, ${exam.title}` : 'Exam'} text={`${exam?.hall ?? ''}\n${when(card.issuedAt)}`} />
        {!!card.note && <View style={{ padding: 16, borderTopWidth: 0.5, borderTopColor: theme.line, gap: 2 }}><T kind="small" color="soft">What the invigilator saw</T><T>{card.note}</T></View>}
      </Panel>
      {card.photo && <Image source={{ uri: fileUrl(card.photo) }} cachePolicy="memory-disk" contentFit="cover" accessibilityLabel="Evidence photo" style={{ height: 220, borderRadius: 20, marginTop: 14, backgroundColor: theme.sunken }} />}
      <Heading title="What has happened" />
      <Panel style={{ padding: 18 }}>
        {steps.map((step, index) => (
          <View key={step.title} style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ alignItems: 'center', width: 14 }}><View style={{ width: 11, height: 15, borderRadius: 3, marginTop: 4, backgroundColor: step.red ? theme.red : theme.green }} />{index < steps.length - 1 && <View style={{ flex: 1, width: 2, marginVertical: 4, backgroundColor: theme.line }} />}</View>
            <View style={{ flex: 1, gap: 2, paddingBottom: index < steps.length - 1 ? 18 : 0 }}><T kind="strong">{step.title}</T>{!!step.text && <T color="soft">{step.text}</T>}<T kind="small" color="soft">{when(step.at)}</T></View>
          </View>
        ))}
      </Panel>
      <Heading title="Signatures" />
      <Panel>{SIGNERS.map((as, index) => { const item = card.signatures.find((one) => one.as === as); return <Row key={as} first={!index} title={name(item?.userId)} text={JOBS[as]} right={item?.path ? <SignatureView path={item.path} height={46} /> : <Badge text="Signed" tone="green" />} />; })}</Panel>
      <RevokeSheet card={open === 'revoke' ? card : null} onClose={() => setOpen(null)} />
      <Sheet open={open === 'appeal' || open === 'accept' || open === 'reject'} title={open === 'appeal' ? 'Appeal this card' : open === 'accept' ? 'Accept this appeal?' : 'Reject this appeal?'} onClose={() => setOpen(null)}>
        <T color="soft">{open === 'appeal' ? 'Say what happened in your own words. You can appeal a card once. The points stay until the Exams Office decides.' : open === 'accept' ? `${plural(card.points, 'point')} will be removed at once.` : 'The card and its points stay.'}</T>
        <Field label={open === 'appeal' ? 'What happened?' : 'Reason for your decision'} value={words} onChangeText={setWords} multiline maxLength={500} autoCapitalize="sentences" />
        <Button title={open === 'appeal' ? 'Send appeal' : open === 'accept' ? 'Accept appeal' : 'Reject appeal'} kind={open === 'accept' ? 'good' : 'primary'} busy={busy} disabled={words.trim().length < (open === 'appeal' ? 10 : 5)} onPress={() => void submit()} />
      </Sheet>
    </Screen>
  );
}
