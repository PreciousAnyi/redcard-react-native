import type { ReactElement } from 'react';
import { ScrollView } from 'react-native';

import { buzz } from '@/lib/haptics';
import { clock, weekday } from '@/lib/format';
import { EDGE, useTheme } from '@/lib/theme';
import { T, Tap } from './ui';

export function Choices<K extends string | number>({ items, value, onChange }: { items: { key: K; label: string; top?: string }[]; value: K | null; onChange: (key: K) => void }): ReactElement {
  const theme = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -EDGE, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: EDGE }}>
      {items.map((item) => {
        const on = item.key === value;
        return (
          <Tap key={item.key} accessibilityLabel={`${item.top ?? ''} ${item.label}`.trim()} accessibilityState={{ selected: on }} onPress={() => { buzz('tick'); onChange(item.key); }} style={{ minWidth: 56, minHeight: 46, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? theme.red : theme.sunken }}>
            {item.top && <T kind="small" style={{ color: on ? theme.onRedSoft : theme.soft, fontSize: 12, lineHeight: 15 }}>{item.top}</T>}
            <T kind="strong" style={{ color: on ? '#FFFFFF' : theme.ink }}>{item.label}</T>
          </Tap>
        );
      })}
    </ScrollView>
  );
}

const DAY = 86_400_000;
const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16];
/** Picks a day in the next three weeks and an hour. */
export function MomentPicker({ day, hour, onDay, onHour }: { day: number | null; hour: number | null; onDay: (day: number) => void; onHour: (hour: number) => void }): ReactElement {
  const today = new Date().setHours(12, 0, 0, 0);
  const days = Array.from({ length: 21 }, (_, index) => new Date(today + (index + 1) * DAY).setHours(0, 0, 0, 0));
  return (
    <>
      <T kind="label" color="soft">Day</T>
      <Choices items={days.map((at) => ({ key: at, top: weekday(at), label: new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }))} value={day} onChange={onDay} />
      <T kind="label" color="soft">Time</T>
      <Choices items={HOURS.map((at) => ({ key: at, label: clock(new Date(2026, 0, 1, at).getTime()) }))} value={hour} onChange={onHour} />
    </>
  );
}
