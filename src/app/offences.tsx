import { useState, type ReactElement } from 'react';
import { View } from 'react-native';

import { MAX_POINTS } from '@shared/rules';
import type { Offence } from '@shared/types';
import { MinusIcon, PlusIcon } from '@/components/icons';
import { Screen } from '@/components/Screen';
import { Sheet } from '@/components/Sheet';
import { Button, IconButton, Panel, Points, Row, T } from '@/components/ui';
import { buzz } from '@/lib/haptics';
import { send, useData, useMe } from '@/lib/store';

export default function Offences(): ReactElement {
  const { offences } = useData();
  const admin = useMe().role === 'admin';
  const [editing, setEditing] = useState<Offence | null>(null);
  const [points, setPoints] = useState(0);
  const [busy, setBusy] = useState(false);
  const step = (by: number): void => { buzz('tick'); setPoints((old) => Math.max(1, Math.min(MAX_POINTS, old + by))); };
  const save = async (): Promise<void> => { setBusy(true); if (await send('PATCH', `/offences/${editing?.id}`, { points }, 'Points saved')) setEditing(null); setBusy(false); };
  return (
    <Screen back title="Offences and points">
      <T color="soft" style={{ marginBottom: 16 }}>{admin ? 'Tap an offence to change its points. Cards already issued keep the points they had.' : 'At 10 points you hold a yellow card. At 20 the exam committee steps in.'}</T>
      <Panel>{[...offences].sort((a, b) => a.points - b.points).map((item, index) => <Row key={item.id} first={!index} left={<Points value={item.points} />} title={item.title} text={item.hint} onPress={admin ? () => { setPoints(item.points); setEditing(item); } : undefined} />)}</Panel>
      <Sheet open={!!editing} title={editing?.title ?? ''} onClose={() => setEditing(null)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28, paddingVertical: 10 }}>
          <IconButton icon={MinusIcon} label="One point less" onPress={() => step(-1)} /><Points value={points} size={96} /><IconButton icon={PlusIcon} label="One point more" onPress={() => step(1)} />
        </View>
        <Button title="Save points" busy={busy} disabled={points === editing?.points} onPress={() => void save()} />
      </Sheet>
    </Screen>
  );
}
