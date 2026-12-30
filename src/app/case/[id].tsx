import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { OUTCOMES, userOf } from '@shared/rules';
import type { Outcome } from '@shared/types';
import { MomentPicker } from '@/components/Choices';
import { CalendarBlankIcon, GavelIcon } from '@/components/icons';
import { CardRow, caseState } from '@/components/records';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Avatar, Badge, Button, Empty, Field, Heading, IconTile, Panel, Row, T } from '@/components/ui';
import { clock, longDate, when } from '@/lib/format';
import { send, useData, useMe } from '@/lib/store';

export default function CasePage(): ReactElement {
  const data = useData();
  const me = useMe();
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = data.cases.find((one) => one.id === id);
  const [open, setOpen] = useState<'hearing' | 'close' | null>(null);
  const [day, setDay] = useState<number | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome>('warning');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  if (!item) return <Screen back title="Case"><Empty icon={GavelIcon} title="Case not found" text="It may belong to another account." /></Screen>;
  const student = userOf(data, item.studentId);
  const live = item.state === 'open' || item.state === 'scheduled';
  const cards = data.cards.filter((card) => card.studentId === item.studentId && card.issuedAt <= (item.closedAt ?? Infinity) && (live ? card.status === 'active' : card.status !== 'active'));
  const run = async (path: string, body: object, done: string): Promise<void> => { setBusy(true); if (await send('POST', `/cases/${item.id}/${path}`, body, done)) setOpen(null); setBusy(false); };
  return (
    <Screen back title="Committee case" footer={me.role === 'admin' && live ? (
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title={item.hearingAt ? 'New date' : 'Set hearing'} icon={CalendarBlankIcon} kind={item.hearingAt ? 'quiet' : 'primary'} onPress={() => setOpen('hearing')} style={{ flex: 1 }} />
        <Button title="Decide" icon={GavelIcon} kind={item.hearingAt ? 'primary' : 'quiet'} onPress={() => setOpen('close')} style={{ flex: 1 }} />
      </View>
    ) : undefined}>
      <View style={{ gap: 10, marginBottom: 18 }}><Badge {...caseState(item)} /><T kind="title" accessibilityRole="header">{me.role === 'student' ? `You reached ${item.points} points` : `${student?.name} reached ${item.points} points`}</T></View>
      <Panel>
        {me.role === 'admin' && <Row first left={<Avatar name={student?.name ?? '?'} />} title={student?.name ?? 'Student'} text={`${student?.no}\n${student?.department}`} onPress={() => router.push(`/student/${item.studentId}`)} />}
        <Row first={me.role !== 'admin'} left={<IconTile icon={CalendarBlankIcon} tone={item.hearingAt ? 'yellow' : 'plain'} />} title={item.hearingAt ? longDate(item.hearingAt) : live ? 'No hearing date yet' : 'No hearing was held'} text={item.hearingAt ? `Hearing at ${clock(item.hearingAt)}` : `Opened ${when(item.openedAt)}`} />
        {item.outcome && <Row left={<IconTile icon={GavelIcon} tone={item.outcome === 'cleared' ? 'green' : 'red'} />} title={OUTCOMES[item.outcome]} text={item.note || 'No note'} />}
      </Panel>
      {me.role === 'student' && live && <T color="soft" style={{ marginTop: 14 }}>You can bring one person with you. An appeal you have open is decided before the hearing.</T>}
      {cards.length > 0 && <><Heading title="Cards behind this case" /><Panel>{cards.map((card, index) => <CardRow key={card.id} card={card} first={!index} />)}</Panel></>}
      <Sheet open={open === 'hearing'} title="Hearing date" onClose={() => setOpen(null)}>
        <MomentPicker day={day} hour={hour} onDay={setDay} onHour={setHour} />
        <Button title="Save and tell the student" busy={busy} disabled={day === null || hour === null} onPress={() => void run('hearing', { at: new Date(day ?? 0).setHours(hour ?? 0) }, 'Hearing date saved')} />
      </Sheet>
      <Sheet open={open === 'close'} title="Committee decision" onClose={() => setOpen(null)}>
        <Panel>{(Object.keys(OUTCOMES) as Outcome[]).map((key, index) => <Row key={key} first={!index} title={OUTCOMES[key]} onPress={() => setOutcome(key)} right={<Badge text={outcome === key ? 'Chosen' : 'Choose'} tone={outcome === key ? 'red' : 'plain'} />} />)}</Panel>
        <Field label="Note for the student" value={note} onChangeText={setNote} multiline maxLength={500} autoCapitalize="sentences" />
        <T kind="small" color="soft">This closes the case and sets the student’s points back to 0. It cannot be undone.</T>
        <Button title="Close case" busy={busy} onPress={() => void run('close', { outcome, note }, 'Case closed')} />
      </Sheet>
    </Screen>
  );
}
