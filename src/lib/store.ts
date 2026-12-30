import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Data, Role, User } from '@shared/types';
import { accessToken, API, ApiError, call, hasSession, keepTokens, signOutThere, whenExpired, type Session, type State } from './api';
import { toast } from './toast';

export type ThemeChoice = 'system' | 'light' | 'dark';
type Store = {
  /** The last records from the server, kept on the phone so the app opens without internet. */
  data: Data;
  userId: string | null;
  demo: boolean;
  theme: ThemeChoice;
  loaded: boolean;
  offline: boolean;
};
const NOTHING: Data = { users: [], offences: [], exams: [], cards: [], cases: [], sheets: [], attendance: {}, notices: [], events: [], seen: {} };

export const useStore = create<Store>()(
  persist((): Store => ({ data: NOTHING, userId: null, demo: false, theme: 'system', loaded: false, offline: false }), {
    name: 'redcard',
    version: 1,
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ data, userId, demo, theme }) => ({ data, userId, demo, theme }),
    onRehydrateStorage: () => () => {
      void hasSession().catch(() => false).then((there) => useStore.setState(there ? { loaded: true } : { loaded: true, userId: null, data: NOTHING }));
    },
  }),
);

export const useData = (): Data => useStore((state) => state.data);
const NOBODY: User = { id: '', no: '', name: '', role: 'student', department: '', status: 'pending' };
/** The signed-in person. Screens behind sign-in can rely on it. */
export const useMe = (): User => useStore((state) => state.data.users.find((user) => user.id === state.userId)) ?? NOBODY;

const accept = ({ me, demo, data }: State): void => { useStore.setState({ userId: me, demo, data, offline: false }); };

export const setTheme = (theme: ThemeChoice): void => { useStore.setState({ theme }); };
export async function adopt(session: Session): Promise<void> {
  await keepTokens(session);
  accept(session.state);
}
const forget = (): void => { void keepTokens(null); useStore.setState({ userId: null, data: NOTHING, demo: false }); };
export function signOut(): void { signOutThere(); forget(); }
whenExpired(() => { if (useStore.getState().userId) toast('Please sign in again.', 'error'); forget(); });

const explain = (error: unknown): void => {
  if (!(error instanceof ApiError)) throw error;
  if (error.status !== 401) toast(error.message, 'error');
};

/** Sends one change and shows the result. Answers null, with a message on screen, when it did not work. */
export async function send(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, done?: string): Promise<State | null> {
  try {
    const state = await call<State>(method, path, body);
    accept(state);
    if (done) toast(done);
    return state;
  } catch (error) {
    explain(error);
    return null;
  }
}
export async function openDemo(role: Role): Promise<boolean> {
  try {
    const inDemo = useStore.getState().demo && useStore.getState().userId;
    await adopt(await call<Session>('POST', inDemo ? '/demo/switch' : '/demo', { role }, !!inDemo));
    return true;
  } catch (error) {
    explain(error);
    return false;
  }
}

export async function sync(): Promise<void> {
  if (!useStore.getState().userId) return;
  try {
    accept(await call<State>('GET', '/state'));
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 0) useStore.setState({ offline: true });
  }
}

/** Keeps the records current: on opening, on coming back to the app, and when the server says something changed. */
export function useLive(): void {
  const userId = useStore((state) => (state.loaded ? state.userId : null));
  useEffect(() => {
    if (!userId) return;
    let socket: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let soon: ReturnType<typeof setTimeout> | undefined;
    let ended = false;
    let wait = 1000;
    const connect = async (): Promise<void> => {
      const again = (): void => { if (!ended) { clearTimeout(retry); retry = setTimeout(() => void connect(), wait); wait = Math.min(wait * 2, 30_000); } };
      const token = await accessToken().catch(() => null);
      if (ended) return;
      if (!token) return again();
      const base = API.startsWith('/') ? `${window.location.origin}${API}` : API;
      const mine = new WebSocket(`${base.replace(/^http/, 'ws')}/live`);
      socket = mine;
      mine.onopen = () => mine.send(token);
      mine.onmessage = () => {
        wait = 1000;
        // Many changes in a row need only one update.
        clearTimeout(soon);
        soon = setTimeout(() => void sync(), 250);
      };
      mine.onclose = again;
    };
    void connect();
    void sync();
    const active = AppState.addEventListener('change', (state) => { if (state === 'active') void sync(); });
    return () => { ended = true; clearTimeout(retry); clearTimeout(soon); active.remove(); socket?.close(); };
  }, [userId]);
}
