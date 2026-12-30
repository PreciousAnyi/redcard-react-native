import type { ReactElement, ReactNode } from 'react';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { buzz } from '@/lib/haptics';
import { CSS_EASE_OUT } from '@/lib/motion';
import { initials } from '@/lib/format';
import { radius, type, useTheme, type TextKind, type Theme } from '@/lib/theme';
import { CaretRightIcon, EyeIcon, EyeSlashIcon, type Icon } from './icons';

export function T({ kind = 'body', color = 'ink', style, center, ...rest }: TextProps & { kind?: TextKind; color?: keyof Theme; center?: boolean }): ReactElement {
  const theme = useTheme();
  return <Text maxFontSizeMultiplier={1.6} {...rest} style={[type[kind], { color: theme[color] }, center && { textAlign: 'center' }, style]} />;
}

/** Shrinks a little under the finger. */
export function Tap({ children, style, outer, ...rest }: Omit<PressableProps, 'style' | 'children'> & { children: ReactNode; style?: StyleProp<ViewStyle>; outer?: StyleProp<ViewStyle> }): ReactElement {
  const [down, setDown] = useState(false);
  return (
    <Pressable accessibilityRole="button" pressRetentionOffset={16} {...rest} style={outer} onPressIn={() => setDown(true)} onPressOut={() => setDown(false)}>
      <Animated.View style={[styles.tap, style, down && !rest.disabled && styles.down]}>{children}</Animated.View>
    </Pressable>
  );
}

type ButtonKind = 'primary' | 'quiet' | 'good' | 'danger' | 'onRed';
export function Button({ title, icon: Glyph, kind = 'primary', busy, disabled, onPress, style, small }: { title: string; icon?: Icon; kind?: ButtonKind; busy?: boolean; disabled?: boolean; onPress: () => void; style?: StyleProp<ViewStyle>; small?: boolean }): ReactElement {
  const theme = useTheme();
  const look = {
    primary: [theme.red, theme.onRed], good: [theme.green, theme.onRed], quiet: [theme.sunken, theme.ink], danger: [theme.redSoft, theme.redText], onRed: ['#FFFFFF', '#8C0A11'],
  }[kind];
  const off = disabled || busy;
  return (
    <Tap accessibilityLabel={title} accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress} outer={style} style={[styles.button, small && styles.buttonSmall, { backgroundColor: look[0], opacity: disabled ? 0.45 : 1 }]}>
      {busy ? <ActivityIndicator color={look[1]} /> : (
        <>
          {Glyph && <Glyph size={small ? 18 : 21} color={look[1]} weight="bold" />}
          <T kind={small ? 'label' : 'strong'} style={{ color: look[1] }} numberOfLines={1}>{title}</T>
        </>
      )}
    </Tap>
  );
}

export function IconButton({ icon: Glyph, label, onPress, color, bg, dot }: { icon: Icon; label: string; onPress: () => void; color?: string; bg?: string; dot?: boolean }): ReactElement {
  const theme = useTheme();
  return (
    <Tap accessibilityLabel={label} onPress={onPress} hitSlop={6} style={[styles.icon, { backgroundColor: bg ?? theme.surface, borderColor: bg ? 'transparent' : theme.line }]}>
      <Glyph size={22} color={color ?? theme.ink} weight="regular" />
      {dot && <View style={[styles.dot, { backgroundColor: theme.red, borderColor: theme.surface }]} />}
    </Tap>
  );
}

export function Panel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }): ReactElement {
  const theme = useTheme();
  return <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.line, boxShadow: theme.shadow }, style]}>{children}</View>;
}

/** A list row. Rows change colour when pressed, because a shrinking full-width row looks odd. */
export function Row({ left, title, text, right, onPress, first, label }: { left?: ReactNode; title: string; text?: string; right?: ReactNode; onPress?: () => void; first?: boolean; label?: string }): ReactElement {
  const theme = useTheme();
  const inside = (
    <>
      {left}
      <View style={styles.rowText}>
        <T kind="strong" numberOfLines={2}>{title}</T>
        {!!text && <T kind="small" color="soft" numberOfLines={4}>{text}</T>}
      </View>
      {right ?? (onPress ? <CaretRightIcon size={18} color={theme.faint} weight="bold" /> : null)}
    </>
  );
  const line = !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.line };
  if (!onPress) return <View style={[styles.row, line]}>{inside}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.row, line, pressed && { backgroundColor: theme.sunken }]}>{inside}</Pressable>;
}

export type Tone = 'red' | 'yellow' | 'green' | 'plain';
export function Badge({ text, tone = 'plain', icon: Glyph }: { text: string; tone?: Tone; icon?: Icon }): ReactElement {
  const theme = useTheme();
  const look = { red: [theme.redSoft, theme.redText], yellow: [theme.yellowSoft, theme.yellowText], green: [theme.greenSoft, theme.greenText], plain: [theme.sunken, theme.soft] }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: look[0] }]}>
      {Glyph && <Glyph size={14} color={look[1]} weight="bold" />}
      <T kind="small" style={{ color: look[1] }} numberOfLines={1}>{text}</T>
    </View>
  );
}

/** Points, printed on a small red card. */
export function Points({ value, off, size = 44 }: { value: number; off?: boolean; size?: number }): ReactElement {
  const theme = useTheme();
  return (
    <View accessible accessibilityLabel={`${value} points${off ? ', not counting' : ''}`} style={[styles.points, { width: size * 0.82, height: size * 1.12, borderRadius: size * 0.16, backgroundColor: off ? 'transparent' : theme.red, borderColor: off ? theme.faint : theme.red }]}>
      <T kind="heading" style={{ color: off ? theme.faint : theme.onRed, fontSize: size * 0.43, lineHeight: size * 0.52, textDecorationLine: off ? 'line-through' : 'none' }}>{value}</T>
    </View>
  );
}

export function Avatar({ name, size = 44, onRed }: { name: string; size?: number; onRed?: boolean }): ReactElement {
  const theme = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: onRed ? 'rgba(255,255,255,0.18)' : theme.redSoft }}>
      <T kind="label" style={{ color: onRed ? '#FFFFFF' : theme.redText, fontSize: size * 0.34, lineHeight: size * 0.44 }}>{initials(name)}</T>
    </View>
  );
}

export function IconTile({ icon: Glyph, tone = 'red' }: { icon: Icon; tone?: Tone }): ReactElement {
  const theme = useTheme();
  const look = { red: [theme.redSoft, theme.redText], yellow: [theme.yellowSoft, theme.yellowText], green: [theme.greenSoft, theme.greenText], plain: [theme.sunken, theme.soft] }[tone];
  return <View style={[styles.tile, { backgroundColor: look[0] }]}><Glyph size={23} color={look[1]} weight="duotone" /></View>;
}

export function Field({ label, error, icon: Glyph, secret, style, multiline, ...rest }: TextInputProps & { label: string; error?: string; icon?: Icon; secret?: boolean }): ReactElement {
  const theme = useTheme();
  const [focus, setFocus] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.field}>
      <T kind="label" color="soft">{label}</T>
      <View style={[styles.input, multiline && styles.inputTall, { backgroundColor: theme.surface, borderColor: error ? theme.redText : focus ? theme.ink : theme.line }]}>
        {Glyph && <Glyph size={20} color={theme.faint} />}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={theme.faint}
          selectionColor={theme.red}
          autoCorrect={false}
          {...rest}
          multiline={multiline}
          secureTextEntry={secret && !shown}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          style={[type.body, styles.inputText, { color: theme.ink }, multiline && { textAlignVertical: 'top', height: 92 }, style]}
        />
        {secret && <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'} hitSlop={12} onPress={() => setShown(!shown)}>{shown ? <EyeSlashIcon size={21} color={theme.soft} /> : <EyeIcon size={21} color={theme.soft} />}</Pressable>}
      </View>
      {!!error && <T kind="small" color="redText" accessibilityLiveRegion="polite">{error}</T>}
    </View>
  );
}

export function Segments<K extends string>({ items, value, onChange }: { items: { key: K; label: string }[]; value: K; onChange: (key: K) => void }): ReactElement {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const each = (width - 8) / items.length;
  const index = items.findIndex((item) => item.key === value);
  return (
    <View accessibilityRole="tablist" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={[styles.segments, { backgroundColor: theme.sunken }]}>
      {width > 0 && <Animated.View style={[styles.pill, { width: each, backgroundColor: theme.surface, boxShadow: theme.shadow, transform: [{ translateX: each * index }] }]} />}
      {items.map((item) => (
        <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: item.key === value }} onPress={() => { if (item.key !== value) buzz('tick'); onChange(item.key); }} style={styles.segment}>
          <T kind="label" color={item.key === value ? 'ink' : 'soft'} numberOfLines={1}>{item.label}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function Empty({ icon: Glyph, title, text, children }: { icon: Icon; title: string; text: string; children?: ReactNode }): ReactElement {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <Glyph size={48} color={theme.redText} weight="duotone" />
      <T kind="heading" center>{title}</T>
      <T color="soft" center style={{ maxWidth: 290 }}>{text}</T>
      {children}
    </View>
  );
}

export function Heading({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }): ReactElement {
  return (
    <View style={styles.heading}>
      <T kind="heading" accessibilityRole="header">{title}</T>
      {action && <Pressable accessibilityRole="button" hitSlop={12} onPress={onPress}><T kind="label" color="redText">{action}</T></Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  tap: { transform: [{ scale: 1 }], transitionProperty: 'transform', transitionDuration: 120, transitionTimingFunction: CSS_EASE_OUT } as unknown as ViewStyle,
  down: { transform: [{ scale: 0.97 }] },
  button: { minHeight: 54, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 18 },
  buttonSmall: { minHeight: 42, paddingHorizontal: 14, borderRadius: 12 },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  dot: { position: 'absolute', top: 9, right: 10, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
  panel: { borderRadius: radius.card, borderWidth: 1, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 13, minHeight: 68 },
  rowText: { flex: 1, gap: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.chip, alignSelf: 'flex-start' },
  points: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.500 },
  tile: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  field: { gap: 7 },
  input: { minHeight: 54, borderWidth: 1.500, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  inputTall: { paddingVertical: 12, alignItems: 'flex-start' },
  inputText: { flex: 1, minWidth: 0, paddingVertical: 0, ...({ outlineStyle: 'none' } as object) },
  segments: { flexDirection: 'row', borderRadius: 14, padding: 4 },
  pill: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 11, transitionProperty: 'transform', transitionDuration: 220, transitionTimingFunction: CSS_EASE_OUT } as unknown as ViewStyle,
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 44, paddingHorizontal: 20 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 12 },
});
