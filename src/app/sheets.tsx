import { router, useLocalSearchParams } from 'expo-router';
import type { ReactElement } from 'react';
import { View } from 'react-native';

import { examOf } from '@shared/rules';
import { CameraIcon, ImagesIcon, PlusIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { SheetImage } from '@/components/SheetImage';
import { Button, Empty, T, Tap } from '@/components/ui';
import { when } from '@/lib/format';
import { useData } from '@/lib/store';
import { useTheme } from '@/lib/theme';

export default function Sheets(): ReactElement {
  const theme = useTheme();
  const data = useData();
  const { exam } = useLocalSearchParams<{ exam?: string }>();
  const sheets = data.sheets.filter((sheet) => !exam || sheet.examId === exam);
  const add = (): void => router.push({ pathname: '/capture', params: exam ? { exam } : {} });
  return (
    <Screen back title={exam ? `${examOf(data, exam)?.code ?? 'Exam'} sheets` : 'Saved sheets'} right={sheets.length ? <Button small title="Add" icon={PlusIcon} onPress={add} /> : undefined}>
      {!sheets.length && <Empty icon={ImagesIcon} title="No sheets yet" text="Photos of signed attendance sheets are kept here."><Button title="Take a photo" icon={CameraIcon} onPress={add} style={{ marginTop: 14 }} /></Empty>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {sheets.map((sheet) => (
          <Tap key={sheet.id} accessibilityLabel={sheet.name} onPress={() => router.push(`/sheet/${sheet.id}`)} outer={{ width: '47%' }} style={{ gap: 8 }}>
            <View style={{ height: 190, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: theme.line, backgroundColor: theme.sunken }}><SheetImage uri={sheet.uri} label="" /></View>
            <View><T kind="label" numberOfLines={1}>{sheet.name}</T><T kind="small" color="soft">{when(sheet.at)}</T></View>
          </Tap>
        ))}
      </View>
    </Screen>
  );
}
