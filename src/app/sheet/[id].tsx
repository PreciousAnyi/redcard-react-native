import { Asset } from 'expo-asset';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactElement } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { userOf } from '@shared/rules';
import type { Sheet as Photo } from '@shared/types';
import { DownloadSimpleIcon, ImagesIcon, TrashIcon } from '@/components/icons';
import { goBack, Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { SheetImage } from '@/components/SheetImage';
import { Button, Empty, T } from '@/components/ui';
import { fileUrl } from '@/lib/api';
import { when } from '@/lib/format';
import { SETTLE } from '@/lib/motion';
import { send, useData, useMe } from '@/lib/store';
import { toast } from '@/lib/toast';

async function download(sheet: Photo): Promise<void> {
  const name = `${sheet.name.replace(/[^\w -]/g, '').trim() || 'sheet'}.jpg`;
  try {
    const sample = sheet.uri === 'sample' ? await Asset.fromModule(require('../../../assets/images/sample-sheet.jpg')).downloadAsync() : null;
    const from = sample ? (sample.localUri ?? sample.uri) : fileUrl(sheet.uri);
    if (Platform.OS === 'web') {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await (await fetch(from)).blob());
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      return;
    }
    const uri = sample ? from : (await File.downloadFileAsync(from, new File(Paths.cache, name), { idempotent: true })).uri;
    await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', dialogTitle: name });
  } catch {
    toast('The photo could not be downloaded.', 'error');
  }
}

export default function SheetPage(): ReactElement {
  const data = useData();
  const me = useMe();
  const { id } = useLocalSearchParams<{ id: string }>();
  const sheet = data.sheets.find((item) => item.id === id);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const start = useSharedValue({ scale: 1, x: 0, y: 0 });
  const gesture = useMemo(() => {
    const begin = (): void => { 'worklet'; start.set({ scale: scale.get(), x: x.get(), y: y.get() }); };
    const home = (): void => { 'worklet'; scale.set(withSpring(1, SETTLE)); x.set(withSpring(0, SETTLE)); y.set(withSpring(0, SETTLE)); };
    const pinch = Gesture.Pinch().onStart(begin).onUpdate((event) => { scale.set(Math.max(0.8, Math.min(5, start.get().scale * event.scale))); }).onEnd(() => { if (scale.get() < 1.05) home(); });
    const pan = Gesture.Pan().minDistance(4).onStart(begin).onUpdate((event) => { if (scale.get() > 1) { x.set(start.get().x + event.translationX); y.set(start.get().y + event.translationY); } });
    const twice = Gesture.Tap().numberOfTaps(2).onEnd(() => { if (scale.get() > 1.05) home(); else scale.set(withSpring(2.4, SETTLE)); });
    return Gesture.Simultaneous(pinch, pan, twice);
  }, [scale, start, x, y]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));
  if (!sheet) return <Screen back title="Sheet"><Empty icon={ImagesIcon} title="Photo not found" text="It may have been deleted." /></Screen>;
  const mine = me.role === 'admin' || sheet.takenBy === me.id;
  const remove = async (): Promise<void> => { setBusy(true); if (await send('DELETE', `/sheets/${sheet.id}`, undefined, 'Photo deleted')) { setRemoving(false); goBack(); } setBusy(false); };
  return (
    <Screen back title={sheet.name} scroll={false} footer={<View style={{ flexDirection: 'row', gap: 10 }}>{mine && <Button title="Delete" icon={TrashIcon} kind="quiet" onPress={() => setRemoving(true)} style={{ flex: 1 }} />}<Button title="Download" icon={DownloadSimpleIcon} onPress={() => void download(sheet)} style={{ flex: 1.3 }} /></View>}>
      <GestureDetector gesture={gesture}><View style={styles.window}><Animated.View style={[StyleSheet.absoluteFill, move]}><SheetImage uri={sheet.uri} label={sheet.name} fit="contain" /></Animated.View></View></GestureDetector>
      <T kind="small" color="soft" center style={{ paddingVertical: 12 }}>{`Taken by ${userOf(data, sheet.takenBy)?.name ?? 'staff'}, ${when(sheet.at)}. Double tap to zoom.`}</T>
      <Sheet open={removing} title="Delete this photo?" onClose={() => setRemoving(false)}><T color="soft">It will be removed for everyone and cannot be brought back.</T><Button title="Delete photo" icon={TrashIcon} busy={busy} onPress={() => void remove()} /></Sheet>
    </Screen>
  );
}
const styles = StyleSheet.create({ window: { flex: 1, borderRadius: 20, overflow: 'hidden', ...({ touchAction: 'none' } as object) } });
