// Simple view: only what is needed to create a project with the wizard and to edit it. A display setting of this computer, off by default.
import type { ViewId } from '../domain/views.js';

const KEY = 'pt.simple';
/** Views that stay visible in the simple view. */
export const SIMPLE_VIEWS: readonly ViewId[] = ['projects', 'objects', 'dashboard', 'backups', 'help'];

export function isSimple(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
export function setSimple(on: boolean): void {
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* not saved; applies until the window closes */ }
}
export const viewVisible = (id: ViewId): boolean => !isSimple() || SIMPLE_VIEWS.includes(id);
