// Simple view: only what is needed to create a project with the wizard and to edit it. A display setting of this computer, on by default.
import type { ViewId } from '../domain/views.js';

const KEY = 'pt.simple';
/** Views that stay visible in the simple view. */
export const SIMPLE_VIEWS: readonly ViewId[] = ['projects', 'objects', 'dashboard', 'delegations', 'backups', 'help'];

let touring = false;
/** The guided introduction also visits views that the simple view hides. */
export function showAllForTour(on: boolean): void { touring = on; }
export function isSimple(): boolean {
  if (touring) return false;
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
}
export function setSimple(on: boolean): void {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* not saved; applies until the window closes */ }
}
export const viewVisible = (id: ViewId): boolean => !isSimple() || SIMPLE_VIEWS.includes(id);
