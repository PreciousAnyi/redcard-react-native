import { useColorScheme, type TextStyle } from 'react-native';

import { useStore } from './store';

const light = {
  bg: '#FBF6F6', surface: '#FFFFFF', sunken: '#F5EBEB', line: '#ECDCDD',
  ink: '#26090C', soft: '#6F5356', faint: '#8F7376',
  red: '#BE0F17', redDeep: '#8C0A11', redSoft: '#FCE7E8', redText: '#AE0D15', onRed: '#FFFFFF', onRedSoft: '#FFD9DB',
  yellow: '#F2B705', yellowSoft: '#FFF2C7', yellowText: '#765300',
  green: '#0F7544', greenSoft: '#DFF3E8', greenText: '#0B6238',
  shade: 'rgba(38,9,12,0.45)', shadow: '0 1px 2px rgba(90,20,26,0.06), 0 8px 24px rgba(90,20,26,0.07)', lift: '0 18px 40px rgba(120,8,16,0.28)',
};
export type Theme = typeof light;
const dark: Theme = {
  bg: '#15080A', surface: '#221113', sunken: '#2E181B', line: '#40262A',
  ink: '#FCF0F0', soft: '#C9AAAD', faint: '#A38387',
  red: '#CF1D27', redDeep: '#8C0A11', redSoft: '#421419', redText: '#FF9095', onRed: '#FFFFFF', onRedSoft: '#FFD9DB',
  yellow: '#F5C02A', yellowSoft: '#3D2E08', yellowText: '#F9D570', green: '#1A8A56', greenSoft: '#11331F', greenText: '#74DEA8',
  shade: 'rgba(0,0,0,0.6)', shadow: '0 1px 2px rgba(0,0,0,0.3)', lift: '0 18px 40px rgba(0,0,0,0.55)',
};

export function useDark(): boolean {
  const system = useColorScheme();
  const choice = useStore((state) => state.theme);
  return choice === 'system' ? system === 'dark' : choice === 'dark';
}
export const useTheme = (): Theme => (useDark() ? dark : light);

const face = (weight: string): string => `SchibstedGrotesk_${weight}`;
export const type = {
  hero: { fontFamily: face('800ExtraBold'), fontSize: 34, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: face('700Bold'), fontSize: 26, lineHeight: 31, letterSpacing: -0.5 },
  heading: { fontFamily: face('700Bold'), fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  strong: { fontFamily: face('600SemiBold'), fontSize: 16, lineHeight: 22 },
  body: { fontFamily: face('400Regular'), fontSize: 16, lineHeight: 23 },
  label: { fontFamily: face('600SemiBold'), fontSize: 14, lineHeight: 19 },
  small: { fontFamily: face('500Medium'), fontSize: 13.500, lineHeight: 19 },
} satisfies Record<string, TextStyle>;
export type TextKind = keyof typeof type;

export const radius = { card: 20, control: 14, chip: 9 };
export const EDGE = 20;
