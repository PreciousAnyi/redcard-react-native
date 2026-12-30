import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { Data } from '@shared/types';

export type State = { me: string; demo: boolean; data: Data; cardId?: string; code?: string };
export type Session = { access: string; refresh: string; state: State };

/** In development the server runs on the computer that serves the app. */
const developmentUrl = (): string => {
  const host = Platform.OS === 'web' ? 'localhost' : (Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost');
  return `http://${host}:4200/api`;
};
export const API = process.env.EXPO_PUBLIC_API_URL ?? (__DEV__ || Platform.OS !== 'web' ? developmentUrl() : '/api');
export const fileUrl = (uri: string): string => (uri.startsWith('/') ? `${API}${uri}` : uri);

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly field?: string) { super(message); }
}

/* ---------- tokens: the refresh token is kept in the phone's secure storage ---------- */

const KEY = 'redcard.refresh';
let access: string | null = null;
let refresh: string | null = null;
export async function keepTokens(next: { access: string; refresh: string } | null): Promise<void> {
  access = next?.access ?? null;
  refresh = next?.refresh ?? null;
  if (Platform.OS === 'web') {
    if (refresh) localStorage.setItem(KEY, refresh);
    else localStorage.removeItem(KEY);
  } else if (refresh) await SecureStore.setItemAsync(KEY, refresh);
  else await SecureStore.deleteItemAsync(KEY);
}
async function readTokens(): Promise<void> {
  refresh ??= Platform.OS === 'web' ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
}
export async function hasSession(): Promise<boolean> {
  await readTokens();
  return !!refresh;
}

let onExpired: () => void = () => undefined;
export const whenExpired = (run: () => void): void => { onExpired = run; };

async function raw(method: string, path: string, body?: unknown, token?: string | null): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20_000);
  try {
    return await fetch(`${API}${path}`, { method, signal: stop.signal, headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(token && { authorization: `Bearer ${token}` }) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('No connection. Check your internet and try again.', 0);
  } finally {
    clearTimeout(timer);
  }
}

// Requests made at the same moment share one refresh, because each refresh token works once.
let renewing: Promise<void> | null = null;
export function renew(): Promise<void> {
  renewing ??= (async () => {
    await readTokens();
    if (!refresh) throw new ApiError('Please sign in again.', 401);
    const response = await raw('POST', '/auth/refresh', { refresh });
    if (response.status === 401) {
      onExpired();
      throw new ApiError('Please sign in again.', 401);
    }
    if (!response.ok) throw new ApiError('Something went wrong. Please try again.', response.status);
    await keepTokens((await response.json()) as { access: string; refresh: string });
  })().finally(() => { renewing = null; });
  return renewing;
}
export async function accessToken(): Promise<string | null> {
  if (!access) await renew();
  return access;
}

/** Calls the API. Signed-in calls renew an expired access token once and try again. */
export async function call<T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown, signedIn = true): Promise<T> {
  let response = await raw(method, path, body, signedIn ? await accessToken() : null);
  if (response.status === 401 && signedIn) {
    await renew();
    response = await raw(method, path, body, access);
  }
  const answer = (await response.json().catch(() => null)) as (T & { error?: string; field?: string }) | null;
  if (!response.ok || !answer) throw new ApiError(answer?.error ?? 'Something went wrong. Please try again.', response.status, answer?.field);
  return answer;
}
export const signOutThere = (): void => { if (refresh) void raw('POST', '/auth/logout', { refresh }).catch(() => undefined); };
