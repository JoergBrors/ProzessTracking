// The one list of views (navigation entries). Order is the order in the navigation (grouped); everything else refers to a view by id, never by number.
export const NAV_GROUPS = ['Übersicht', 'Projektarbeit', 'Steuerung', 'Konfiguration', 'System'] as const;
export const VIEW_DEFS = [
  { id: 'projects', label: 'Projekte', chapter: 'start', needsProject: false, group: 'Übersicht' },
  { id: 'samples', label: 'Beispiele & Vorlagen', chapter: 'samples', needsProject: false, group: 'Übersicht' },
  { id: 'dashboard', label: 'Dashboard', chapter: 'dashboard', needsProject: true, group: 'Übersicht' },
  { id: 'portfolio', label: 'Portfolio', chapter: 'portfolio', needsProject: false, group: 'Übersicht' },
  { id: 'objects', label: 'Objekte', chapter: 'objects', needsProject: true, group: 'Projektarbeit' },
  { id: 'structure', label: 'Struktur', chapter: 'structure', needsProject: true, group: 'Projektarbeit' },
  { id: 'schedule', label: 'Termine', chapter: 'schedule', needsProject: true, group: 'Projektarbeit' },
  { id: 'agile', label: 'Agil', chapter: 'agile', needsProject: true, group: 'Projektarbeit' },
  { id: 'reports', label: 'Berichte', chapter: 'reports', needsProject: true, group: 'Steuerung' },
  { id: 'resources', label: 'Ressourcen', chapter: 'resources', needsProject: true, group: 'Steuerung' },
  { id: 'delegations', label: 'Delegationen', chapter: 'delegate', needsProject: true, group: 'Steuerung' },
  { id: 'template', label: 'Prozessvorlage', chapter: 'dependencies', needsProject: true, group: 'Konfiguration' },
  { id: 'layout', label: 'Eingabelayout', chapter: 'layout', needsProject: true, group: 'Konfiguration' },
  { id: 'fields', label: 'Felddefinitionen', chapter: 'fields', needsProject: true, group: 'Konfiguration' },
  { id: 'assistant', label: 'Assistent', chapter: 'assistant', needsProject: false, group: 'System' },
  { id: 'backups', label: 'Sicherungen', chapter: 'restore', needsProject: false, group: 'System' },
  { id: 'settings', label: 'Einstellungen', chapter: 'settings', needsProject: false, group: 'System' },
  { id: 'help', label: 'Hilfe & Anleitung', chapter: 'start', needsProject: false, group: 'System' },
] as const;
export type ViewId = typeof VIEW_DEFS[number]['id'];
/** Position of a view in the navigation. */
export const viewIndex = (id: ViewId): number => VIEW_DEFS.findIndex((v) => v.id === id);
