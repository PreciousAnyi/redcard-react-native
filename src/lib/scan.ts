/** Passes a scanned number back to the page that asked for it. */
let waiting: ((no: string) => void) | null = null;
export const awaitScan = (then: ((no: string) => void) | null): void => { waiting = then; };
export function finishScan(no: string): void { const then = waiting; waiting = null; then?.(no); }

/** Student codes look like "redcard:20231129274". */
export const readCode = (text: string): string | null => /^redcard:([A-Z0-9/-]{4,20})$/i.exec(text.trim())?.[1]?.toUpperCase() ?? null;
