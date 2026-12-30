import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { byNumber, examOf } from '@shared/rules';
import { CameraIcon, IdentificationCardIcon, XIcon } from '@/components/icons';
import { goBack } from '@/components/Screen';
import { Button, Field, IconButton, T } from '@/components/ui';
import { awaitScan, finishScan, readCode } from '@/lib/scan';
import { send, useData } from '@/lib/store';
import { EDGE, useTheme } from '@/lib/theme';
import { toast } from '@/lib/toast';

/** With an exam it checks students in one after another. Without one it hands back a single number. */
export default function Scan(): ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const data = useData();
  const exam = examOf(data, useLocalSearchParams<{ exam?: string }>().exam ?? '');
  const [permission, ask] = useCameraPermissions();
  const [typed, setTyped] = useState('');
  const last = useRef({ no: '', at: 0 });
  useEffect(() => () => awaitScan(null), []);

  const found = async (no: string): Promise<void> => {
    // The camera reads the same code many times a second.
    if (last.current.no === no && Date.now() - last.current.at < 3000) return;
    last.current = { no, at: Date.now() };
    if (!exam) {
      goBack();
      finishScan(no);
      return;
    }
    const student = byNumber(data, no);
    if (!student) return toast(`${no} is not on the ${exam.code} exam list.`, 'error');
    if (data.attendance[exam.id]?.[student.id]) return toast(`${student.name} is already checked in`);
    await send('PUT', `/exams/${exam.id}/attendance/${student.id}`, { present: true }, `${student.name} checked in`);
  };
  const enter = (): void => { const no = typed.trim(); if (no) { last.current = { no: '', at: 0 }; setTyped(''); void found(no); } };
  return (
    <View style={[styles.page, { backgroundColor: theme.bg, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 14 }]}>
      <View style={styles.top}><T kind="title" accessibilityRole="header" style={{ flex: 1 }}>{exam ? `Check in, ${exam.code}` : 'Scan ID code'}</T><IconButton icon={XIcon} label="Close" onPress={goBack} /></View>
      <View style={[styles.window, { backgroundColor: '#26090C' }]}>
        {permission?.granted ? (
          <>
            <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data: text }) => { const no = readCode(text); if (no) void found(no); else if (last.current.no !== text) { last.current = { no: text, at: Date.now() }; toast('This is not a RedCard ID code.', 'error'); } }} />
            <View pointerEvents="none" style={styles.frame} />
          </>
        ) : (
          <View style={styles.ask}>
            <CameraIcon size={44} color="#FFFFFF" weight="duotone" />
            <T center style={{ color: '#FFFFFF' }}>{permission && !permission.canAskAgain ? 'The camera is off for RedCard. Turn it on in your settings, or type the number below.' : 'Allow the camera to scan the code on the student’s phone.'}</T>
            {permission?.canAskAgain !== false && <Button small title="Allow camera" kind="onRed" onPress={() => void ask()} />}
          </View>
        )}
      </View>
      {exam && <T kind="label" color="soft" center>{`${Object.keys(data.attendance[exam.id] ?? {}).length} of ${exam.studentIds.length} present`}</T>}
      <Field label="Or type the registration number" icon={IdentificationCardIcon} value={typed} onChangeText={setTyped} autoCapitalize="characters" returnKeyType="done" onSubmitEditing={enter} />
      <Button title={exam ? 'Check in' : 'Use this number'} disabled={!typed.trim()} onPress={enter} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: EDGE, gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  window: { flex: 1, borderRadius: 26, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  frame: { width: 220, height: 220, borderRadius: 28, borderWidth: 4, borderColor: '#FFFFFF' },
  ask: { padding: 28, gap: 16, alignItems: 'center' },
});
