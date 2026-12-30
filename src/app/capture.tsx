import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { examsFor, phaseOf } from '@shared/rules';
import { Choices } from '@/components/Choices';
import { CameraIcon, ImagesIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Button, Empty, Field, T } from '@/components/ui';
import { getPicture } from '@/lib/pictures';
import { send, useData, useMe } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { useNow } from '@/lib/use-now';

export default function Capture(): ReactElement {
  const theme = useTheme();
  const me = useMe();
  const now = useNow();
  const exams = examsFor(useData(), me).filter((exam) => phaseOf(exam, now) !== 'upcoming').reverse();
  const asked = useLocalSearchParams<{ exam?: string }>().exam;
  const [examId, setExamId] = useState(asked ?? exams[0]?.id ?? '');
  const [photo, setPhoto] = useState<string | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const name = typed ?? `${exams.find((exam) => exam.id === examId)?.code ?? 'Exam'} attendance`;
  const take = (from: 'camera' | 'library'): void => void getPicture(from).then((made) => made && setPhoto(made));
  const save = async (): Promise<void> => { setBusy(true); if (await send('POST', '/sheets', { examId, name, photo }, 'Sheet saved')) router.replace({ pathname: '/sheets', params: { exam: examId } }); else setBusy(false); };
  if (!exams.length) return <Screen back title="Attendance sheet"><Empty icon={CameraIcon} title="No exam yet" text="You can photograph the paper sheet once an exam has started." /></Screen>;
  return (
    <Screen back title="Attendance sheet" footer={<Button title="Save sheet" busy={busy} disabled={!photo || !name.trim()} onPress={() => void save()} />}>
      <View style={{ gap: 18 }}>
        <View style={{ height: 300, borderRadius: 22, borderWidth: photo ? 0 : 1.5, borderStyle: 'dashed', borderColor: theme.faint, backgroundColor: theme.sunken, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          {photo ? <Image source={{ uri: photo }} contentFit="contain" accessibilityLabel="The photo you took" style={{ width: '100%', height: '100%' }} /> : <><CameraIcon size={56} color={theme.redText} weight="duotone" /><T color="soft" center style={{ maxWidth: 240 }}>Lay the signed sheet flat and fit the whole page in the photo.</T></>}
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title={photo ? 'Take again' : 'Camera'} icon={CameraIcon} kind={photo ? 'quiet' : 'primary'} onPress={() => take('camera')} style={{ flex: 1 }} />
          <Button title="Photos" icon={ImagesIcon} kind="quiet" onPress={() => take('library')} style={{ flex: 1 }} />
        </View>
        <View style={{ gap: 8 }}><T kind="label" color="soft">Exam</T><Choices items={exams.map((exam) => ({ key: exam.id, label: exam.code }))} value={examId} onChange={setExamId} /></View>
        <Field label="Name" value={name} onChangeText={setTyped} maxLength={80} />
      </View>
    </Screen>
  );
}
