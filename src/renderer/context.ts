import type { ProjectData } from '../domain/model.js';

export interface Open { uuid: string; name: string; revision: number; data: ProjectData; backupError: string | null }
export const pt = (window as any).pt as Record<string, (...args: any[]) => Promise<any>> & { onCommand(h: (c: string) => void): void; onAiText(h: (text: string) => void): void; onAiStep(h: (step: { tool?: string; ok?: boolean }) => void): void };
export const state: { open: Open | null; view: number; render: () => Promise<void>; side: (title: string, content: HTMLElement) => void; closeSide: () => void } = { open: null, view: 0, render: async () => {}, side: () => {}, closeSide: () => {} };

const el = (id: string) => document.getElementById(id)!;
export const status = (text: string) => { el('status').textContent = text; };
export const showError = (e: unknown) => { el('alert').textContent = e ? (e as Error).message ?? String(e) : ''; };

/** Runs an action and never swallows its error. */
export async function run<T>(action: () => Promise<T>, success?: string): Promise<T | undefined> {
  showError(null);
  try {
    const result = await action();
    if (success) status(success);
    return result;
  } catch (e) {
    showError(e);
    status('⚠ Nicht gespeichert');
    return undefined;
  }
}

export async function openProject(uuid: string) {
  const result = await pt['open']!(uuid);
  state.open = { uuid, name: result.info.name, revision: result.info.revision, data: result.data, backupError: result.backupError };
}
export async function reload() {
  if (state.open) await openProject(state.open.uuid);
  await state.render();
}
