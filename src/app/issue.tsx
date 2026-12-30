import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeIn, interpolate, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { scheduleOnRN } from 'react-native-worklets';

import { acceptsCards, byNumber, examOf, examsFor, issueBlock, userOf } from '@shared/rules';
import type { Exam, Offence, Signature, Signer, User } from '@shared/types';
import { CameraIcon, CaretUpIcon, CheckIcon, ClipboardTextIcon, ImagesIcon, MagnifyingGlassIcon, PencilSimpleLineIcon, ScanIcon, TrashIcon, XIcon } from '@/components/icons';
import { Screen, goBack } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { SignaturePad, SignatureView } from '@/components/Signature';
import { DateTile } from '@/components/records';
import { Avatar, Badge, Button, Empty, Field, IconButton, Panel, Points, Row, T } from '@/components/ui';
import { clock } from '@/lib/format';
import { buzz } from '@/lib/haptics';
import { CSS_EASE_OUT, EASE_OUT, project, rubberband, SNAP_BACK } from '@/lib/motion';
import { getPicture } from '@/lib/pictures';
import { awaitScan } from '@/lib/scan';
import { send, useData, useMe } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { toast } from '@/lib/toast';
import { useNow } from '@/lib/use-now';

const JOBS: Record<Signer, string> = { invigilator: 'Invigilator', chief: 'Chief invigilator', officer: 'Exam officer' };
const TITLES = ['Which exam?', 'Which student?', 'What happened?', 'Add details', 'Three signatures', 'Check and issue'];
const FADE = FadeIn.duration(180).easing(EASE_OUT);
const POP = ZoomIn.duration(340).easing(EASE_OUT);

export default function Issue(): ReactElement {
  const theme = useTheme();
  const data = useData();
  const me = useMe();
  const now = useNow();
  const params = useLocalSearchParams<{ exam?: string }>();
  const exams = examsFor(data, me).filter((exam) => acceptsCards(exam, now)).reverse();
  const given = params.exam ?? (exams.length === 1 ? exams[0].id : undefined);
  const start = given ? 1 : 0;
  const [step, setStep] = useState(start);
  const [examId, setExamId] = useState(given ?? '');
  const [studentId, setStudentId] = useState('');
  const [offenceId, setOffenceId] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [signatures, setSignatures] = useState<Signature[]>([]);
  const [signing, setSigning] = useState<Signer | null>(null);
  const [search, setSearch] = useState('');
  const [sending, setSending] = useState(false);
  const [issued, setIssued] = useState<{ id: string; ref: string } | null>(null);
  const exam = examOf(data, examId);
  const student = userOf(data, studentId);
  const offence = data.offences.find((item) => item.id === offenceId);
  const signers: { as: Signer; user?: User }[] = exam ? [{ as: 'invigilator', user: me }, { as: 'chief', user: userOf(data, exam.chiefId) }, { as: 'officer', user: userOf(data, exam.officerId) }] : [];
  const signer = signers.find((item) => item.as === signing);

  const pickStudent = (user: User): void => {
    if (!exam?.studentIds.includes(user.id)) return toast(`${user.name} is not on the ${exam?.code} exam list.`, 'error');
    buzz('tick');
    setStudentId(user.id);
    setSearch('');
    setStep(2);
  };
  const scan = (): void => {
    awaitScan((no) => { const user = byNumber(data, no); if (user) pickStudent(user); else toast('This student is not on the exam list.', 'error'); });
    router.push('/scan');
  };
  const pickOffence = (id: string): void => {
    const stop = issueBlock(data, me, { examId, studentId, offenceId: id }, now);
    if (stop) return toast(stop, 'error');
    buzz('tick');
    setOffenceId(id);
    setStep(3);
  };
  const issue = async (): Promise<boolean> => {
    setSending(true);
    const state = await send('POST', '/cards', { examId, studentId, offenceId, note, signatures, ...(photo && { photo }) });
    setSending(false);
    const card = state?.data.cards.find((item) => item.id === state.cardId);
    if (!card) return false;
    buzz('success');
    setIssued({ id: card.id, ref: card.ref });
    return true;
  };
  const back = (): void => (step > start && !issued ? setStep(step - 1) : goBack());

  if (issued) {
    return (
      <Screen scroll={false} footer={<><Button title="View card" onPress={() => router.replace(`/card/${issued.id}`)} /><Button title="Done" kind="quiet" onPress={goBack} /></>}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <Animated.View entering={POP} style={[styles.big, { backgroundColor: theme.red, boxShadow: theme.lift, marginBottom: 22 }]}><T maxFontSizeMultiplier={1} style={styles.bigNumber}>{offence?.points}</T><CheckIcon size={30} color="#FFFFFF" weight="bold" /></Animated.View>
          <T kind="title" center>{`${issued.ref} issued`}</T>
          <T color="soft" center style={{ maxWidth: 290 }}>{`${student?.name} has been told and has 7 days to appeal. You can revoke this card for 24 hours.`}</T>
        </View>
      </Screen>
    );
  }
  if (!exams.length && !exam) return <Screen back title="Issue a card"><Empty icon={ClipboardTextIcon} title="No exam to add a card to" text="You can issue cards during an exam you are working in, and for 24 hours after it." /></Screen>;

  const words = search.trim().toLowerCase();
  const students = (exam?.studentIds ?? []).map((id) => userOf(data, id)).filter((user): user is User => !!user && (!words || user.name.toLowerCase().includes(words) || user.no.toLowerCase().includes(words)));
  const allSigned = signatures.length === 3;
  const footer = step === 3 ? <Button title="Continue" onPress={() => setStep(4)} /> : step === 4 ? <Button title="Continue" disabled={!allSigned} onPress={() => setStep(5)} /> : undefined;
  return (
    <Screen back={false} scroll={step !== 5} footer={footer} title={TITLES[step]} right={<IconButton icon={XIcon} label="Close" onPress={goBack} />}>
      <View style={{ gap: 14, marginBottom: 18 }}>
        <View accessible accessibilityLabel={`Step ${step} of 5`} style={{ flexDirection: 'row', gap: 5 }}>
          {[1, 2, 3, 4, 5].map((item) => <View key={item} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: theme.sunken, overflow: 'hidden' }}><Animated.View style={{ height: 5, width: '100%', backgroundColor: theme.red, transform: [{ translateX: item <= step ? '0%' : '-101%' }], transitionProperty: 'transform', transitionDuration: 260, transitionTimingFunction: CSS_EASE_OUT }} /></View>)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30 }}>
          {step > start && <Pressable accessibilityRole="button" hitSlop={12} onPress={back}><T kind="label" color="redText">Back</T></Pressable>}
          <T kind="small" color="soft" numberOfLines={1} style={{ flex: 1 }}>{[step > 0 && exam?.code, step > 1 && student?.name, step > 2 && offence?.title].filter(Boolean).join(', ')}</T>
        </View>
      </View>

      <Animated.View key={step} entering={FADE} style={step === 5 && { flex: 1 }}>
        {step === 0 && <Panel>{exams.map((item, index) => <Row key={item.id} first={!index} left={<DateTile at={item.start} live={now <= item.end} />} title={`${item.code}, ${item.title}`} text={`${item.hall}, ${clock(item.start)} to ${clock(item.end)}`} onPress={() => { setExamId(item.id); setStep(1); }} />)}</Panel>}

        {step === 1 && (
          <View style={{ gap: 14 }}>
            <Button title="Scan ID code" icon={ScanIcon} onPress={scan} />
            <Field label="Or find them on the exam list" icon={MagnifyingGlassIcon} value={search} onChangeText={setSearch} placeholder="Name or registration number" />
            <Panel>{students.length ? students.map((user, index) => <Row key={user.id} first={!index} left={<Avatar name={user.name} />} title={user.name} text={user.no} onPress={() => pickStudent(user)} />) : <Row first title="Nobody found" text="Only students on this exam list can get a card" />}</Panel>
          </View>
        )}

        {step === 2 && <Panel>{data.offences.map((item: Offence, index) => <Row key={item.id} first={!index} left={<Points value={item.points} />} title={item.title} text={item.hint} onPress={() => pickOffence(item.id)} />)}</Panel>}

        {step === 3 && (
          <View style={{ gap: 18 }}>
            <Field label="What did you see?" value={note} onChangeText={setNote} multiline maxLength={500} placeholder="For example: phone in left pocket, switched on" autoCapitalize="sentences" />
            <View style={{ gap: 7 }}>
              <T kind="label" color="soft">Photo evidence (you can skip this)</T>
              {photo ? (
                <View><Image source={{ uri: photo }} contentFit="cover" accessibilityLabel="Evidence photo" style={{ width: '100%', height: 210, borderRadius: 18 }} /><View style={{ position: 'absolute', top: 10, right: 10 }}><IconButton icon={TrashIcon} label="Remove photo" onPress={() => setPhoto(null)} /></View></View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button title="Camera" icon={CameraIcon} kind="quiet" onPress={() => void getPicture('camera').then((made) => made && setPhoto(made))} style={{ flex: 1 }} />
                  <Button title="Photos" icon={ImagesIcon} kind="quiet" onPress={() => void getPicture('library').then((made) => made && setPhoto(made))} style={{ flex: 1 }} />
                </View>
              )}
            </View>
          </View>
        )}

        {step === 4 && (
          <View style={{ gap: 12 }}>
            {signers.map(({ as, user }) => {
              const done = signatures.find((item) => item.as === as);
              return (
                <Panel key={as}>
                  <Row first left={<Avatar name={user?.name ?? '?'} />} title={user?.name ?? 'Staff'} text={`${JOBS[as]}, ${user?.no ?? ''}`} right={<Button small title={done ? 'Redo' : 'Sign'} icon={PencilSimpleLineIcon} kind={done ? 'quiet' : 'primary'} onPress={() => setSigning(as)} />} />
                  {done && <View style={{ alignItems: 'center', paddingBottom: 12 }}><SignatureView path={done.path} /></View>}
                </Panel>
              );
            })}
          </View>
        )}

        {step === 5 && exam && student && offence && <Pull exam={exam} student={student} offence={offence} note={note} busy={sending} onIssue={issue} />}
      </Animated.View>
      <Sheet open={!!signer} title={signer ? JOBS[signer.as] : ''} onClose={() => setSigning(null)}>
        {signer?.user && <SignaturePad key={signer.as} name={signer.user.name.split(' ')[0]} onDone={(path) => { buzz('snap'); setSignatures((list) => [...list.filter((item) => item.as !== signer.as), { as: signer.as, userId: signer.user?.id ?? '', path }]); setSigning(null); }} />}
      </Sheet>
    </Screen>
  );
}

const PULL = 150;
/** The last step is the referee's gesture: pull the card out of the pocket. A button does the same. */
function Pull({ exam, student, offence, note, busy, onIssue }: { exam: Exam; student: User; offence: Offence; note: string; busy: boolean; onIssue: () => Promise<boolean> }): ReactElement {
  const theme = useTheme();
  const y = useSharedValue(0);
  const from = useSharedValue(0);
  const go = async (): Promise<void> => { if (!(await onIssue())) y.set(withSpring(0, SNAP_BACK)); };
  const send = (): void => { void go(); };
  useAnimatedReaction(() => y.get() < -PULL, (past, before) => { if (before !== null && past !== before) scheduleOnRN(buzz, 'snap'); });
  const pan = useMemo(() => Gesture.Pan().enabled(!busy)
    .onStart(() => { from.set(y.get()); })
    .onUpdate((event) => { const next = from.get() + event.translationY; y.set(next > 0 ? rubberband(next, 120) : next < -PULL - 40 ? -PULL - 40 + rubberband(next + PULL + 40, 200) : next); })
    .onEnd((event) => {
      if (y.get() + project(event.velocityY) / 3 < -PULL) { y.set(withSpring(-PULL - 40, { ...SNAP_BACK, velocity: event.velocityY })); scheduleOnRN(send); }
      else y.set(withSpring(0, { ...SNAP_BACK, velocity: event.velocityY }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the gesture must not be rebuilt while the card is held
    }), [busy]);
  const card = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }, { rotate: `${interpolate(y.get(), [-PULL, 0], [5, 0], 'clamp')}deg` }] }));
  const hint = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [-60, 0], [0, 1], 'clamp') }));
  return (
    <View style={{ flex: 1, justifyContent: 'space-between' }}>
      <Panel>
        <Row first left={<Avatar name={student.name} />} title={student.name} text={student.no} />
        <Row left={<Points value={offence.points} />} title={offence.title} text={note || 'No note added'} />
        <Row title={`${exam.code}, ${exam.hall}`} text="Signed by all three" right={<Badge text="Ready" tone="green" icon={CheckIcon} />} />
      </Panel>
      <View style={styles.stage}>
        <Animated.View pointerEvents="none" style={[styles.hint, hint]}><CaretUpIcon size={22} color={theme.redText} weight="bold" /><T kind="label" color="redText">Pull the card up to issue it</T></Animated.View>
        <GestureDetector gesture={pan}>
          <Animated.View accessible accessibilityRole="button" accessibilityLabel="Issue the card" accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={send} style={[styles.big, { backgroundColor: theme.red, boxShadow: theme.lift }, styles.grab, card]}>
            {busy ? <ActivityIndicator color="#FFFFFF" style={{ height: 70 }} /> : <T maxFontSizeMultiplier={1} style={styles.bigNumber}>{offence.points}</T>}
          </Animated.View>
        </GestureDetector>
        <View style={[styles.pocket, { backgroundColor: theme.surface, borderColor: theme.line }]}>
          <View style={[styles.seam, { borderColor: theme.line }]} />
          <Pressable accessibilityRole="button" disabled={busy} hitSlop={10} onPress={() => { y.set(withTiming(-PULL - 40, { duration: 280, easing: EASE_OUT })); send(); }}><T kind="label" color="soft">Or tap here to issue</T></Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  big: { width: 150, height: 206, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 6 },
  bigNumber: { fontFamily: 'SchibstedGrotesk_800ExtraBold', fontSize: 76, lineHeight: 82, letterSpacing: -3, color: '#FFFFFF' },
  stage: { height: 300, alignItems: 'center', justifyContent: 'flex-end' },
  hint: { position: 'absolute', top: 0, alignItems: 'center', gap: 2 },
  grab: { position: 'absolute', bottom: 22, justifyContent: 'flex-start', paddingTop: 18, ...({ touchAction: 'none', cursor: 'grab' } as object) },
  pocket: { width: '100%', height: 118, borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, alignItems: 'center', gap: 26 },
  seam: { alignSelf: 'stretch', marginHorizontal: 14, marginTop: 12, borderTopWidth: 1.5, borderStyle: 'dashed' },
});
