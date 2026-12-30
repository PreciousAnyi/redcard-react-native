import { useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { View } from 'react-native';

import { userOf } from '@shared/rules';
import { NewspaperIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Empty, T } from '@/components/ui';
import { longDate } from '@/lib/format';
import { useData } from '@/lib/store';

export default function Article(): ReactElement {
  const data = useData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const notice = data.notices.find((item) => item.id === id);
  if (!notice) return <Screen back title="News"><Empty icon={NewspaperIcon} title="Message not found" text="It may have been removed." /></Screen>;
  return (
    <Screen back title="News">
      <T kind="title" accessibilityRole="header">{notice.title}</T>
      <T kind="small" color="soft" style={{ marginTop: 8, marginBottom: 20 }}>{`${userOf(data, notice.by)?.name ?? 'Exams Office'}, ${longDate(notice.at)}`}</T>
      <View style={{ gap: 14 }}>{notice.body.split(/\n{2,}/).map((text, index) => <T key={index} style={{ fontSize: 17, lineHeight: 27 }}>{text}</T>)}</View>
    </Screen>
  );
}
