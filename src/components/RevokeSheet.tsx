import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import type { Card } from '@shared/types';
import { send } from '@/lib/store';
import { ArrowCounterClockwiseIcon } from './icons';
import { Sheet } from './Sheet';
import { Button, Field, T, Tap } from './ui';
import { useTheme } from '@/lib/theme';

const REASONS = ['Wrong student', 'Wrong offence', 'Issued by mistake'];

export function RevokeSheet({ card, onClose }: { card: Card | null; onClose: () => void }): ReactElement {
  const theme = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (): Promise<void> => {
    if (!card) return;
    setBusy(true);
    if (await send('POST', `/cards/${card.id}/revoke`, { reason }, `${card.ref} revoked, ${card.points} points removed`)) { setReason(''); onClose(); }
    setBusy(false);
  };
  return (
    <Sheet open={!!card} title={`Revoke ${card?.ref ?? 'card'}?`} onClose={onClose}>
      <T color="soft">The points stop counting at once. The card stays on file with your reason.</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {REASONS.map((text) => <Tap key={text} accessibilityState={{ selected: reason === text }} onPress={() => setReason(text)} style={{ paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', borderRadius: 12, backgroundColor: reason === text ? theme.redSoft : theme.sunken }}><T kind="label" color={reason === text ? 'redText' : 'ink'}>{text}</T></Tap>)}
      </View>
      <Field label="Reason" value={reason} onChangeText={setReason} multiline maxLength={500} />
      <Button title="Revoke card" icon={ArrowCounterClockwiseIcon} busy={busy} disabled={reason.trim().length < 5} onPress={() => void go()} />
    </Sheet>
  );
}
