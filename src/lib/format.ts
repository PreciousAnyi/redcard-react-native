const DAY = 86_400_000;
const midnight = (time: number): number => new Date(time).setHours(0, 0, 0, 0);
export const daysBetween = (from: number, to: number): number => Math.round((midnight(to) - midnight(from)) / DAY);

export const clock = (time: number): string => new Date(time).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s/g, '').toLowerCase().replace(':00', '');
export const dayMonth = (time: number): string => new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const longDate = (time: number): string => new Date(time).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const month = (time: number): string => new Date(time).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export const weekday = (time: number): string => new Date(time).toLocaleDateString('en-GB', { weekday: 'short' });

/** "Today", "Yesterday", "Tomorrow", or the date. */
export function day(time: number, now = Date.now()): string {
  const gap = daysBetween(now, time);
  return gap === 0 ? 'Today' : gap === -1 ? 'Yesterday' : gap === 1 ? 'Tomorrow' : dayMonth(time);
}
export const when = (time: number, now = Date.now()): string => `${day(time, now)}, ${clock(time)}`;
export function left(ms: number): string {
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
export const plural = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;
export const initials = (name: string): string => name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();
export const first = (name: string): string => name.split(' ')[0];
