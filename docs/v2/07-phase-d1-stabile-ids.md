# Phase D, Teil 1: stabile UUIDs bei Strukturänderungen

Bisher schrieb `Repository.replace()` ein Projekt bei jeder Strukturänderung (Spalte, Layout, Regel, Delegationsübernahme …) mit **neuen** UUIDs für Felder und Objekte. Das verhinderte stabile Verweise (ADR 0018) für Delegation mit reservierten IDs (Phase D) und Beziehungen (Phase E).

`keepIdentities` (`src/service/repository.ts`) ordnet beim Ersetzen neue Felder und Objekte den gespeicherten zu:
1. gleicher Name beziehungsweise gleiche Objekt-ID → UUID bleibt;
2. genau **eine** Umbenennung (ein Name verschwindet, einer erscheint, gleiche Position) → UUID bleibt;
3. alles andere ist neu. Bei mehrdeutigen Änderungen (zum Beispiel Löschen und Neuanlegen an derselben Stelle, oder Umbenennen zusammen mit einer neuen Spalte) wird bewusst **keine** UUID übernommen, damit nie zwei verschiedene Objekte als dasselbe gelten.

Kein Schema- und kein Dateiformatwechsel; `.ptdb` und Sicherungen sind unverändert. Geprüft: `v2-persistence.test.mjs` (UUIDs bleiben bei neuer Spalte, gelöschtem und neuem Objekt, eindeutiger Umbenennung; mehrdeutiger Fall erbt nichts), dazu die unveränderten `recovery`- und `retention`-Tests und `npm test`.

## Grenzen
- Eine Umbenennung, die mit anderen Änderungen zusammenfällt, verliert die Identität. Eine ausdrückliche Zuordnung durch den Aufrufer (statt Heuristik) ist der nächste Schritt, sobald Oberfläche und Delegation sie brauchen.
- Die ID-Spalte umbenennen (Objekt-ID ändern) gilt als neues Objekt, wenn mehr als eine ID betroffen ist.

## Schon vorhanden und für Phase D genutzt
Feldscope (bearbeiten/lesen/weglassen) und Dreiwege-Abgleich auf Werte gibt es in `delegate.ts`/`domain/delegation.ts`. **Offen für Phase D:** reservierte Nummernblöcke für offline angelegte Objekte (Domäne `numbering.ts` ist fertig, aber nicht an die Delegationsdatei angeschlossen), Neuanlage von Objekten in der Rückgabe, Anzeige im Verlauf.
