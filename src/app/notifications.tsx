import { useEffect, useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { eventsFor } from '@shared/rules';
import { BellIcon } from '@/components/icons';
import { EventRow } from '@/components/records';
import { Screen } from '@/components/Screen';
import { Empty, Heading, Panel } from '@/components/ui';
import { daysBetween } from '@/lib/format';
import { send, useData, useMe } from '@/lib/store';
import { useNow } from '@/lib/use-now';

export default function Notifications(): ReactElement {
  const data = useData();
  const me = useMe();
  const now = useNow();
  // Kept from when the page opened, so new ones stay marked while you read.
  const [seen] = useState(() => data.seen[me.id] ?? 0);
  const events = eventsFor(data, me.id);
  const newest = events[0]?.at ?? 0;
  const read = data.seen[me.id] ?? 0;
  useEffect(() => { if (newest > read) void send('POST', '/notifications/seen'); }, [newest, read]);
  const groups = [{ title: 'Today', list: events.filter((event) => daysBetween(event.at, now) === 0) }, { title: 'Earlier', list: events.filter((event) => daysBetween(event.at, now) > 0) }].filter((group) => group.list.length);
  return (
    <Screen back title="Notifications">
      {!groups.length && <Empty icon={BellIcon} title="Nothing yet" text="Cards, appeals and decisions that involve you show up here." />}
      {groups.map((group) => (
        <View key={group.title}>
          <Heading title={group.title} />
          <Panel>{group.list.map((event, index) => <EventRow key={event.id} event={event} first={!index} fresh={event.at > seen} />)}</Panel>
        </View>
      ))}
    </Screen>
  );
}
