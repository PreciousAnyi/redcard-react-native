import { router } from 'expo-router';
import { useState, type ReactElement } from 'react';

import { BookOpenIcon, NewspaperIcon, PlusIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, Empty, Field, Heading, IconTile, Panel, Row } from '@/components/ui';
import { day } from '@/lib/format';
import { send, useData, useMe } from '@/lib/store';

export default function News(): ReactElement {
  const { notices } = useData();
  const admin = useMe().role === 'admin';
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const post = async (): Promise<void> => { setBusy(true); if (await send('POST', '/notices', { title, body }, 'News posted')) { setWriting(false); setTitle(''); setBody(''); } setBusy(false); };
  return (
    <Screen back title="News and guides" right={admin ? <Button small title="Post" icon={PlusIcon} onPress={() => setWriting(true)} /> : undefined}>
      <Panel><Row first left={<IconTile icon={BookOpenIcon} />} title="How RedCard works" text="Cards, points, appeals and hearings" onPress={() => router.push('/guide')} /></Panel>
      <Heading title="From the Exams Office" />
      {notices.length ? <Panel>{notices.map((notice, index) => <Row key={notice.id} first={!index} left={<IconTile icon={NewspaperIcon} />} title={notice.title} text={day(notice.at)} onPress={() => router.push(`/news/${notice.id}`)} />)}</Panel> : <Empty icon={NewspaperIcon} title="No news yet" text="Messages from the Exams Office appear here." />}
      <Sheet open={writing} title="Post news" onClose={() => setWriting(false)}>
        <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} autoCapitalize="sentences" />
        <Field label="Message" value={body} onChangeText={setBody} multiline maxLength={4000} autoCapitalize="sentences" />
        <Button title="Post to everyone" busy={busy} disabled={title.trim().length < 4 || body.trim().length < 10} onPress={() => void post()} />
      </Sheet>
    </Screen>
  );
}
