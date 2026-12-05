import type { ProjectData } from './model.js';

export function demoData(): ProjectData {
  const row = (n: number, ...s: string[]) => ['NE4-00' + n, 'Musterweg ' + n, 'Musterstadt', ...s];
  return {
    version: 1,
    headers: ['Objekt-ID', 'Gebäude', 'Ort', 'Freigabe', 'Begehung', 'Planung', 'Montage', 'Abnahme', 'Fotodoku'],
    id: 0,
    label: 1,
    steps: [[3], [4, 3], [5, 4], [6, 5], [7, 6, 8], [8, 6]].map(([col, ...deps]) => ({ col: col!, required: true, deps })),
    rows: [
      row(1, 'Erledigt', 'Erledigt', 'In Bearbeitung', 'Offen', 'Offen', 'Offen'),
      row(2, 'Offen', 'Offen', 'Offen', 'Offen', 'Offen', 'Offen'),
      row(3, 'Erledigt', 'Erledigt', 'Erledigt', 'Erledigt', 'Erledigt', 'Erledigt'),
      row(4, 'Erledigt', 'Erledigt', 'Erledigt', 'In Bearbeitung', 'Offen', 'Offen'),
    ],
  };
}
