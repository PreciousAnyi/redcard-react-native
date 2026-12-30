import { create } from 'zustand';

import { buzz } from './haptics';

type Toast = { id: number; text: string; tone: 'good' | 'error' } | null;
export const useToast = create<{ toast: Toast }>(() => ({ toast: null }));
let timer: ReturnType<typeof setTimeout> | undefined;
let count = 0;

export function toast(text: string, tone: 'good' | 'error' = 'good'): void {
  clearTimeout(timer);
  count += 1;
  useToast.setState({ toast: { id: count, text, tone } });
  buzz(tone === 'good' ? 'success' : 'error');
  timer = setTimeout(() => useToast.setState({ toast: null }), tone === 'good' ? 2600 : 4200);
}
