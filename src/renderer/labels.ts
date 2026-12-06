import type { Kind, Op } from '../domain/model.js';

export const KIND_LABELS: Record<Kind, string> = { status: 'Status', text: 'Text / Kennung', number: 'Zahl', date: 'Datum', yesno: 'Ja / Nein (Antwort zählt)', approval: 'Freigabe (nur Ja erfüllt)' };
export const OP_LABELS: Record<Op, string> = { filled: 'Wert vorhanden', equals: 'Wert entspricht', done: 'Prozess erledigt', positive: 'Zahl größer 0', dateOrder: 'Datum spätestens am Vergleichsdatum' };
