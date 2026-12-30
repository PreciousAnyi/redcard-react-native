import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Role } from '@shared/types';
import { buzz } from '@/lib/haptics';
import { useMe } from '@/lib/store';
import { useTheme } from '@/lib/theme';
import { CalendarBlankIcon, CardsIcon, GavelIcon, HouseIcon, IdentificationCardIcon, PlusIcon, UsersIcon, type Icon } from './icons';
import { T, Tap } from './ui';

type Item = { name: 'home' | 'exams' | 'cards' | 'people' | 'account'; label: string; icon: Icon };
const HOME: Item = { name: 'home', label: 'Home', icon: HouseIcon };
const EXAMS: Item = { name: 'exams', label: 'Exams', icon: CalendarBlankIcon };
const ACCOUNT: Item = { name: 'account', label: 'Account', icon: IdentificationCardIcon };
const TABS: Record<Role, Item[]> = {
  student: [HOME, EXAMS, { name: 'cards', label: 'My cards', icon: CardsIcon }, ACCOUNT],
  invigilator: [HOME, EXAMS, { name: 'cards', label: 'History', icon: CardsIcon }, ACCOUNT],
  admin: [HOME, EXAMS, { name: 'cards', label: 'Cards', icon: GavelIcon }, { name: 'people', label: 'People', icon: UsersIcon }, ACCOUNT],
};

export function TabBar({ active }: { active: string }): ReactElement {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const items = TABS[me.role];
  const issue = me.role === 'invigilator' && me.status === 'active';
  const tab = ({ name, label, icon: Glyph }: Item): ReactElement => {
    const on = active === name;
    return (
      <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => { if (!on) { buzz('tick'); router.navigate(`/${name}`); } }} style={styles.tab}>
        <Glyph size={25} color={on ? theme.redText : theme.soft} weight={on ? 'fill' : 'regular'} />
        <T kind="small" maxFontSizeMultiplier={1.1} style={{ color: on ? theme.redText : theme.soft, fontSize: 12, lineHeight: 16 }}>{label}</T>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: theme.surface, borderTopColor: theme.line, paddingBottom: Math.max(insets.bottom, 8) }]}>
      {items.slice(0, 2).map(tab)}
      {issue && (
        <View style={styles.tab}>
          <Tap accessibilityLabel="Issue a card" onPress={() => router.push('/issue')} style={[styles.issue, { backgroundColor: theme.red, boxShadow: theme.lift }]}><PlusIcon size={26} color="#FFFFFF" weight="bold" /></Tap>
        </View>
      )}
      {items.slice(2).map(tab)}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, paddingHorizontal: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 48 },
  // The button is a card, not a circle.
  issue: { width: 44, height: 58, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: -26, transform: [{ rotate: '6deg' }] },
});
