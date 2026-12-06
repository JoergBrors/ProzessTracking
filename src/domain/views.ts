// The one list of views (navigation entries). Order is the order in the navigation; everything else refers to a view by id, never by number.
export const VIEW_DEFS = [
  { id: 'projects', label: 'Projekte', chapter: 'start', needsProject: false },
  { id: 'dashboard', label: 'Dashboard', chapter: 'dashboard', needsProject: true },
  { id: 'objects', label: 'Objekte', chapter: 'objects', needsProject: true },
  { id: 'template', label: 'Prozessvorlage', chapter: 'dependencies', needsProject: true },
  { id: 'layout', label: 'Eingabelayout', chapter: 'layout', needsProject: true },
  { id: 'fields', label: 'Felddefinitionen', chapter: 'fields', needsProject: true },
  { id: 'structure', label: 'Struktur', chapter: 'structure', needsProject: true },
  { id: 'schedule', label: 'Termine', chapter: 'schedule', needsProject: true },
  { id: 'agile', label: 'Agil', chapter: 'agile', needsProject: true },
  { id: 'reports', label: 'Berichte', chapter: 'reports', needsProject: true },
  { id: 'portfolio', label: 'Portfolio', chapter: 'portfolio', needsProject: false },
  { id: 'backups', label: 'Sicherungen', chapter: 'restore', needsProject: false },
  { id: 'settings', label: 'Einstellungen', chapter: 'settings', needsProject: false },
  { id: 'help', label: 'Hilfe & Anleitung', chapter: 'start', needsProject: false },
] as const;
export type ViewId = typeof VIEW_DEFS[number]['id'];
/** Position of a view in the navigation. */
export const viewIndex = (id: ViewId): number => VIEW_DEFS.findIndex((v) => v.id === id);
